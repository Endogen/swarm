import type { Colony, Order } from "./model.ts";
export type Player = {
  id: string;
  name: string;
  version: number;
  colony: Colony;
};
export type Standing = Pick<Player, "id" | "name"> & Omit<Colony, "log">;
export type Action =
  | { type: "buy"; id: string; order: Order }
  | { type: "ascend" }
  | { type: "rename"; name: string };
