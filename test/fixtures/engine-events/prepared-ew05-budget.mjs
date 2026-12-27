// [остаток до первого списания, число успешных списаний, последний остаток]
export const simple = {
  99998: { paid: { paidLoop: 99998 }, budget: [[100000, 99999, 1]] },
  99999: { paid: { paidLoop: 99999 }, budget: [[100000, 100000, 0]] },
  100000: { paid: { paidLoop: 99999 }, budget: [[100000, 100000, 0]] },
};
export const method = {
  99997: { paid: { spinOnce: 1, paidLoop: 99997 }, budget: [[100000, 99999, 1]] },
  99998: { paid: { spinOnce: 1, paidLoop: 99998 }, budget: [[100000, 100000, 0]] },
  99999: { paid: { spinOnce: 1, paidLoop: 99998 }, budget: [[100000, 100000, 0]] },
};
export const dual = { paid: { paidLoopA: 99999, paidLoopB: 99999 },
  budget: [[100000, 100000, 0], [100000, 100000, 0]] };
