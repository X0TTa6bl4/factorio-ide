/** Схема фаз диспетчерской (0019/0002): таймер, X/Y, память, выдача A/B/D. */

const CLOCK = "Signal.Signals.signal_clock";
const PERIOD = "Signal.Signals.signal_P";
const X = "Signal.Signals.signal_X";
const Y = "Signal.Signals.signal_Y";
const A = "Signal.Signals.signal_A";
const B = "Signal.Signals.signal_B";
const D = "Signal.Signals.signal_D";
const G = "Signal.Signals.signal_G";
const ORE = "Signal.Intermediate.iron_ore";
const PLATE = "Signal.Intermediate.iron_plate";
const ALL = "Signal.Meta.signal_everything";

function dispatchAt(phase, name, addr) {
  const clockPhase = phase - 1;
  const conditions = `[\n\t\t{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: ${clockPhase} }, operation: Decider.Operation.EQ },
\t\t{ left_operand: { red: false, green: true, signal: ${addr} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND },
\t\t{ left_operand: { red: false, green: true, signal: ${ORE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND },
\t\t{ left_operand: { red: true, green: false, signal: ${addr} }, right_operand: { constant: 0 }, operation: Decider.Operation.EQ, logic: Decider.Logic.AND }\n\t]`;
  return `Decider DispatcherEmit${name}(
\tred_input: red_dispatcher_match_merge,
\tgreen_input: green_dispatcher_dispatch_bus,
\tgreen_output: green_rail_bus,
\tconditions: ${conditions},
\twhen_true: [
\t\t{ signal: ${addr}, constant: 1 },
\t\t{ signal: ${ORE}, constant: 1 }
\t]
)
Decider DispatcherSpend${name}Depot(
\tred_input: red_dispatcher_match_merge,
\tgreen_input: green_dispatcher_dispatch_bus,
\tred_output: red_dispatcher_depots,
\tconditions: ${conditions},
\twhen_true: [{ signal: ${addr}, constant: -1 }]
)
Decider DispatcherSpend${name}Order(
\tred_input: red_dispatcher_match_merge,
\tgreen_input: green_dispatcher_dispatch_bus,
\tred_output: red_dispatcher_orders,
\tconditions: ${conditions},
\twhen_true: [{ signal: ${ORE}, constant: -1 }]
)
Decider DispatcherMarkSpent${name}(
\tred_input: red_dispatcher_match_merge,
\tgreen_input: green_dispatcher_dispatch_bus,
\tred_output: red_dispatcher_spent,
\tconditions: ${conditions},
\twhen_true: [{ signal: ${addr}, constant: 1 }]
)`;
}

function wipeChannel(wire, channel, label, magnitude) {
  return `Decider Dispatcher${label}Wipe(
\tred_input: ${wire},
\tgreen_input: green_dispatcher_clear_memory,
\tred_output: ${wire},
\tconditions: [
\t\t{ left_operand: { red: false, green: true, signal: ${G} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT },
\t\t{ left_operand: { red: true, green: false, signal: ${channel} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ signal: ${channel}, constant: -${magnitude} }]
)`;
}

export const DISPATCHER_PHASES_SCHEME = `// Фазы clock (red): 1=X, 2–3=шина, 3=защёлка ore/plate, 6=заявки (green clock), 10/11/13=выдача A/B/D, 14=wipe.

Constant DispatcherTimerSettings(
\tred_output: red_dispatcher_timer,
\tenabled: true,
\tsignals: [
\t\t{ signal: ${CLOCK}, constant: 1 },
\t\t{ signal: ${PERIOD}, constant: 60 }
\t]
)

Decider DispatcherTimer(
\tred_input: red_dispatcher_timer,
\tred_output: red_dispatcher_timer,
\tgreen_output: green_dispatcher_clock,
\tconditions: [{
\t\tleft_operand: { red: true, green: false, signal: ${CLOCK} },
\t\tright_operand: { red: true, green: false, signal: ${PERIOD} },
\t\toperation: Decider.Operation.LT
\t}],
\twhen_true: [{ red: true, green: false, signal: ${CLOCK} }]
)

Decider DispatcherFeedDemandOreToMerge(
\tred_input: red_rail_bus,
\tred_output: red_dispatcher_match_merge,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${ORE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT }],
\twhen_true: [
\t\t{ red: true, green: false, signal: ${ORE} },
\t\t{ signal: ${X}, constant: 1 }
\t]
)

Decider DispatcherFeedSupplyOreToMerge(
\tgreen_input: green_rail_bus,
\tred_output: red_dispatcher_match_merge,
\tconditions: [{ left_operand: { red: false, green: true, signal: ${ORE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT }],
\twhen_true: [
\t\t{ red: false, green: true, signal: ${ORE} },
\t\t{ signal: ${Y}, constant: 1 }
\t]
)

Decider DispatcherCaptureDemandOre(
\tred_input: red_dispatcher_match_merge,
\tred_output: red_dispatcher_positive,
\tconditions: [
\t\t{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: 3 }, operation: Decider.Operation.EQ },
\t\t{ left_operand: { red: true, green: false, signal: ${X} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND },
\t\t{ left_operand: { red: true, green: false, signal: ${ORE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: true, green: false, signal: ${ORE} }]
)

Decider DispatcherCaptureSupplyPlate(
\tred_input: red_dispatcher_match_merge,
\tred_output: red_dispatcher_positive,
\tconditions: [
\t\t{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: 3 }, operation: Decider.Operation.EQ },
\t\t{ left_operand: { red: true, green: false, signal: ${Y} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND },
\t\t{ left_operand: { red: true, green: false, signal: ${ORE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ signal: ${PLATE}, constant: 1 }]
)

Decider DispatcherHoldStationLatch(
\tgreen_input: green_dispatcher_clock,
\tred_input: red_dispatcher_positive,
\tred_output: red_dispatcher_positive,
\tconditions: [
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 3 }, operation: Decider.Operation.GTE },
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 12 }, operation: Decider.Operation.LTE, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: true, green: false, signal: ${ALL} }]
)

Decider DispatcherLatchedMatch(
\tred_input: red_dispatcher_positive,
\tred_output: red_dispatcher_matched,
\tconditions: [
\t\t{ left_operand: { red: true, green: false, signal: ${ORE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT },
\t\t{ left_operand: { red: true, green: false, signal: ${PLATE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ signal: ${ORE}, constant: 1 }]
)

Decider DispatcherHoldMatched(
\tgreen_input: green_dispatcher_clock,
\tred_input: red_dispatcher_matched,
\tred_output: red_dispatcher_matched,
\tconditions: [
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 3 }, operation: Decider.Operation.GTE },
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 12 }, operation: Decider.Operation.LTE, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: true, green: false, signal: ${ALL} }]
)

Decider DispatcherPulseX(
\tred_input: red_dispatcher_timer,
\tgreen_output: green_rail_bus,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: 1 }, operation: Decider.Operation.EQ }],
\twhen_true: [{ signal: ${X}, constant: 1 }]
)

Decider DispatcherPublishClockToMatch(
\tred_input: red_dispatcher_timer,
\tred_output: red_dispatcher_match_merge,
\tconditions: [{
\t\tleft_operand: { red: true, green: false, signal: ${CLOCK} },
\t\tright_operand: { red: true, green: false, signal: ${PERIOD} },
\t\toperation: Decider.Operation.LT
\t}],
\twhen_true: [{ red: true, green: false, signal: ${CLOCK} }]
)

Decider DispatcherPublishSpentToMatch(
\tred_input: red_dispatcher_spent,
\tred_output: red_dispatcher_match_merge,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${ALL} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT }],
\twhen_true: [{ red: true, green: false, signal: ${ALL} }]
)

Decider DispatcherCaptureOrders(
\tred_input: red_dispatcher_positive,
\tgreen_input: green_dispatcher_clock,
\tred_output: red_dispatcher_orders,
\tconditions: [
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 6 }, operation: Decider.Operation.EQ },
\t\t{ left_operand: { red: true, green: false, signal: ${ORE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND },
\t\t{ left_operand: { red: true, green: false, signal: ${PLATE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: true, green: false, signal: ${ORE} }]
)

Decider DispatcherHoldOrders(
\tgreen_input: green_dispatcher_clock,
\tred_input: red_dispatcher_orders,
\tred_output: red_dispatcher_orders,
\tconditions: [
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 5 }, operation: Decider.Operation.GTE },
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 12 }, operation: Decider.Operation.LTE, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: true, green: false, signal: ${ALL} }]
)

Decider DispatcherPulseY(
\tred_input: red_dispatcher_timer,
\tgreen_output: green_rail_bus,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: 3 }, operation: Decider.Operation.EQ }],
\twhen_true: [{ signal: ${Y}, constant: 1 }]
)

Decider DispatcherLatchDepotA(
\tred_input: red_dispatcher_timer,
\tgreen_input: green_rail_bus,
\tred_output: red_dispatcher_depots,
\tconditions: [
\t\t{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: 5 }, operation: Decider.Operation.EQ },
\t\t{ left_operand: { red: false, green: true, signal: ${A} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: false, green: true, signal: ${A} }]
)

Decider DispatcherLatchDepotB(
\tred_input: red_dispatcher_timer,
\tgreen_input: green_rail_bus,
\tred_output: red_dispatcher_depots,
\tconditions: [
\t\t{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: 5 }, operation: Decider.Operation.EQ },
\t\t{ left_operand: { red: false, green: true, signal: ${B} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: false, green: true, signal: ${B} }]
)

Decider DispatcherLatchDepotD(
\tred_input: red_dispatcher_timer,
\tgreen_input: green_rail_bus,
\tred_output: red_dispatcher_depots,
\tconditions: [
\t\t{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: 5 }, operation: Decider.Operation.EQ },
\t\t{ left_operand: { red: false, green: true, signal: ${D} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: false, green: true, signal: ${D} }]
)

Decider DispatcherHoldDepots(
\tgreen_input: green_dispatcher_clock,
\tred_input: red_dispatcher_depots,
\tred_output: red_dispatcher_depots,
\tconditions: [
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 4 }, operation: Decider.Operation.GTE },
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 12 }, operation: Decider.Operation.LTE, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: true, green: false, signal: ${ALL} }]
)

Decider DispatcherMirrorOrdersToDispatch(
\tred_input: red_dispatcher_orders,
\tgreen_output: green_dispatcher_dispatch_bus,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${ORE} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT }],
\twhen_true: [{ red: true, green: false, signal: ${ORE} }]
)

Decider DispatcherMirrorDepotsAToDispatch(
\tred_input: red_dispatcher_depots,
\tgreen_output: green_dispatcher_dispatch_bus,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${A} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT }],
\twhen_true: [{ red: true, green: false, signal: ${A} }]
)

Decider DispatcherMirrorDepotsBToDispatch(
\tred_input: red_dispatcher_depots,
\tgreen_output: green_dispatcher_dispatch_bus,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${B} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT }],
\twhen_true: [{ red: true, green: false, signal: ${B} }]
)

Decider DispatcherMirrorDepotsDToDispatch(
\tred_input: red_dispatcher_depots,
\tgreen_output: green_dispatcher_dispatch_bus,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${D} }, right_operand: { constant: 0 }, operation: Decider.Operation.GT }],
\twhen_true: [{ red: true, green: false, signal: ${D} }]
)

Decider DispatcherHoldSpent(
\tgreen_input: green_dispatcher_clock,
\tred_input: red_dispatcher_spent,
\tred_output: red_dispatcher_spent,
\tconditions: [
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 9 }, operation: Decider.Operation.GTE },
\t\t{ left_operand: { red: false, green: true, signal: ${CLOCK} }, right_operand: { constant: 12 }, operation: Decider.Operation.LTE, logic: Decider.Logic.AND }
\t],
\twhen_true: [{ red: true, green: false, signal: ${ALL} }]
)

${dispatchAt(10, "A", A)}
${dispatchAt(11, "B", B)}
${dispatchAt(13, "D", D)}

Decider DispatcherClearMemoryGate(
\tred_input: red_dispatcher_timer,
\tgreen_output: green_dispatcher_clear_memory,
\tconditions: [{ left_operand: { red: true, green: false, signal: ${CLOCK} }, right_operand: { constant: 14 }, operation: Decider.Operation.EQ }],
\twhen_true: [{ signal: ${G}, constant: 1 }],
\twhen_false: [{ signal: ${G}, constant: -1 }]
)

${wipeChannel("red_dispatcher_orders", ORE, "Orders", 8)}
${wipeChannel("red_dispatcher_depots", A, "DepotA", 16)}
${wipeChannel("red_dispatcher_depots", B, "DepotB", 16)}
${wipeChannel("red_dispatcher_depots", D, "DepotD", 16)}
${wipeChannel("red_dispatcher_spent", A, "SpentA", 1)}
${wipeChannel("red_dispatcher_spent", B, "SpentB", 1)}
${wipeChannel("red_dispatcher_spent", D, "SpentD", 1)}
${wipeChannel("red_dispatcher_positive", ORE, "PositiveOre", 8)}
${wipeChannel("red_dispatcher_positive", PLATE, "PositivePlate", 8)}
${wipeChannel("red_dispatcher_matched", ORE, "Matched", 8)}

`;