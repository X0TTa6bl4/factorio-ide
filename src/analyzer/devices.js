import { Engine } from "../engine/index.js";
import { invalid } from "./syntax.js";

export const forms = new Map();
for (const type of Engine.getCombinatorTypes().value) {
  if (type === "event") continue;
  const name = type[0].toUpperCase() + type.slice(1);
  forms.set(name, {
    type, variants: Engine.getSchema(type).value.variants, operations: Engine.getOperations(type).value,
  });
}

const colors = new Map([["r", "red"], ["g", "green"]]);
const records = new Map([
  ["signals", ["signal", "constant"]],
  ["sections", ["active", "multiplier", "filters", "group"]],
  ["filters", ["signal", "min", "max"]],
  ["conditions", ["leftOperand", "rightOperand", "operation", "logic"]],
  ["index", ["constant", "signal"]],
  ["source", ["quality", "signal"]],
]);

function identifier(node) {
  if (node.kind !== "identifier") invalid(node);
  return node.value;
}

function colorOf(token) {
  const color = colors.get(identifier(token));
  if (!color) invalid(token);
  return color;
}

function ordered(entries) {
  return [...colors.values()].filter((color) => entries.has(color)).map((color) => entries.get(color));
}

function mask(node) {
  if (node.kind !== "array") invalid(node);
  const result = new Map();
  for (const token of node.items) {
    const color = colorOf(token);
    if (result.has(color)) invalid(token);
    result.set(color, color);
  }
  return ordered(result);
}

function ports(node, direction, register) {
  if (node.kind !== "array") invalid(node);
  const result = new Map();
  for (const token of node.items) {
    if (token.kind !== "path" || token.parts.length !== 2) invalid(token);
    const [prefix, name] = token.parts;
    const color = colorOf(prefix);
    if (result.has(color)) invalid(token);
    result.set(color, register(token, name.value, color, direction));
  }
  return ordered(result);
}

export function deviceFields(form, names, operation) {
  const { variants } = form;
  let variant;
  if (variants[0].operation) {
    variant = variants.find((entry) => entry.operation === operation);
  } else if (form.type === "constant") {
    variant = variants.find(({ fields }) => fields.some(({ name }) =>
      (name === "signals" || name === "sections") && names.has(name)));
  } else {
    variant = variants[0];
  }
  const allowed = new Set((variant?.fields ?? variants.flatMap((v) => v.fields)).map((field) => field.name));
  allowed.delete("id");
  if (variants[0].operation) allowed.add("operation");
  return allowed;
}

export function nestedFields(name, fixed) {
  if (name === "leftOperand" || name === "rightOperand") return fixed ? ["constant"] : ["signal", "source"];
  if (name === "whenTrue" || name === "whenFalse") return fixed ? ["signal", "constant"] : ["signal", "source"];
  return records.get(name);
}

export function buildDevice(declaration, path, context) {
  const { read, register, locations, report } = context;
  const form = forms.get(declaration.type.value);
  if (!form) invalid(declaration.type);
  const device = { type: form.type, input: [], output: [] };
  if (form.type === "constant") device.enabled = true;
  if (form.type === "decider") {
    device.whenTrue = [];
    device.whenFalse = [];
  }
  locations.set(path, declaration.type);

  function fieldValue(name, node, pointer) {
    locations.set(pointer, node);
    switch (name) {
      case "input":
      case "output":
        return ports(node, name === "input" ? "in" : "out", register);
      case "operation":
      case "compare":
      case "logic":
      case "sort":
        return identifier(node);
      case "quality":
        if (node.kind === "path" && node.parts[0].value === "Quality" && node.parts.length === 2) {
          return node.parts[1].value;
        }
        return identifier(node);
      case "active":
      case "enabled":
      case "highest":
        if (!["true", "false"].includes(identifier(node))) invalid(node);
        return node.value === "true";
      case "group":
        return node.kind === "string" ? node.value : identifier(node);
      case "signals":
      case "sections":
      case "filters":
      case "conditions":
      case "whenTrue":
      case "whenFalse":
        if (node.kind !== "array") invalid(node);
        return node.items.map((item, i) => nested(name, item, pointer + "/" + i));
      case "leftOperand":
      case "rightOperand":
      case "index":
      case "source":
        return nested(name, node, pointer);
      case "max":
        if (node.kind === "identifier" && node.value === "null") return null;
        break;
    }
    return read(node);
  }

  function nested(name, node, pointer) {
    if (node.kind !== "record") invalid(node);
    locations.set(pointer, node);
    const operand = name === "leftOperand" || name === "rightOperand";
    const output = name === "whenTrue" || name === "whenFalse";
    const fixed = node.items.some(({ key }) => key.value === "constant");
    const allowed = nestedFields(name, fixed);
    const result = {};
    for (const { key, value } of node.items) {
      if (!allowed.includes(key.value)) invalid(key);
      const child = pointer + "/" + key.value;
      if (key.value === "source") {
        locations.set(child, value);
        result.source = mask(value);
      } else {
        result[key.value] = fieldValue(key.value, value, child);
      }
    }
    if ((operand || output) && !fixed && Object.hasOwn(result, "signal")) {
      result.source ??= [];
      if (!result.source.length) {
        report("empty-source", locations.get(pointer + "/source") ?? locations.get(pointer + "/signal"), "warning");
      }
    }
    return result;
  }

  const operation = declaration.value.items.find(({ key }) => key.value === "operation");
  if (form.variants[0].operation) {
    if (!operation) invalid(declaration.type);
    if (!form.operations.includes(identifier(operation.value))) invalid(operation.value);
  }
  const allowed = deviceFields(form, new Set(declaration.value.items.map(({ key }) => key.value)), operation?.value.value);
  for (const { key, value } of declaration.value.items) {
    if (!allowed.has(key.value)) invalid(key);
    device[key.value] = fieldValue(key.value, value, path + "/" + key.value);
    if (key.value === "operation" && device.operation === "TIME") locations.set("/world", value);
  }
  return device;
}
