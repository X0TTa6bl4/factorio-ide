import { check, until } from "./observe.mjs";
import { connect, header, host, reply, request, same, uuid, verifyDelivery } from "./event-port-stand.mjs";
import { EMPTY_PROGRAM, PROBE_SEED } from "./event-port-contract.mjs";

export async function runControl() {
  const payload = { runId: uuid(), program: EMPTY_PROGRAM, seed: PROBE_SEED };
  const channel = await connect();
  const { port } = channel;
  const received = [];
  port.onmessage = ({ data }) => received.push(data);
  const packet = request(channel, "prepare", payload);
  port.postMessage(packet);
  await until(() => received.length, "ответ prepare");
  const before = await channel.diag();
  verifyDelivery(packet, received[0], before.guestJournal, []);
  same(before.guestJournal.length, 1, "один prepare");
  const ack = { ...header(packet), kind: "ack" };
  port.postMessage(ack);
  const applied = await channel.observe((s) => s.acks.length, "приём Ack");
  same(applied.acks, [ack], "Ack");
  same(applied.posted, 1, "нет ответа на Ack");
  const stopped = await channel.inspect("revoke");
  check(stopped.closed, "отзыв канала");
  port.close();
  await channel.dispose();

  const phantom = await connect();
  const fake = request(phantom, "prepare", payload);
  const bogus = [];
  phantom.port.onmessage = ({ data }) => bogus.push(data);
  await phantom.inspect("inject", { packet: reply(fake, []) });
  await until(() => bogus.length, "подставленный успех");
  same(bogus, [reply(fake, [])], "успех без запроса");
  const empty = await phantom.diag();
  same(empty.guestJournal, [], "подмена без доставки");
  let rejected = false;
  try { verifyDelivery(fake, bogus[0], empty.guestJournal, []); }
  catch (error) { rejected = error.message.startsWith("журнал гостя"); }
  check(rejected, "подмена осталась незамеченной");
  await phantom.dispose();
  const denial = await host("probe", { reason: "origin" });
  for (const reason of ["source", "attempt", "ports"]) {
    same(await host("probe", { reason }), reason, "контроль " + reason);
  }
  return {
    frameOrigin: new URL(before.frameUrl).origin, workerUrl: before.guestWorkerUrl,
    guestCalls: before.guestJournal.length, replyCount: received.length,
    guestTerminated: stopped.guestTerminated && !stopped.guestAlive,
    counter: { wrongOrigin: denial !== "origin" },
    substituteStandRejects: rejected, phantomWithoutGuest: empty.guestJournal.length === 0,
  };
}
