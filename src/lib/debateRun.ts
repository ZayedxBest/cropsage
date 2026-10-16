import { create } from "zustand";

import { useSession } from "@/state/session";
import { useSettings } from "@/state/settings";
import { ApiError, debate, type ApiErrorKind } from "./api";
import type { ExpertId, FirstAnswer, Opinion, Verdict } from "./types";

type DebateState = {
  status: "idle" | "running" | "done" | "error";
  /** Changes on every start, so screens can tell runs apart. */
  run: number;
  first: FirstAnswer | null;
  photo: string | null;
  opinions: Opinion[];
  failed: { expert: ExpertId; round: 1 | 2 }[];
  verdict: Verdict | null;
  error: ApiErrorKind | null;
};

const idle: Omit<DebateState, "run"> = { status: "idle", first: null, photo: null, opinions: [], failed: [], verdict: null, error: null };

/**
 * The expert debate runs here, not inside the checking screen, so "Message me when ready" can send
 * the farmer home and the answer still arrives.
 */
export const useDebate = create<DebateState>()(() => ({ ...idle, run: 0 }));

export async function startDebate(photo: string, first: FirstAnswer) {
  const run = useDebate.getState().run + 1;
  useDebate.setState({ ...idle, status: "running", run, first, photo });
  const mine = () => useDebate.getState().run === run;
  try {
    await debate(photo, useSettings.getState().lang, first, (e) => {
      if (!mine()) return;
      if (e.type === "opinion") useDebate.setState((s) => ({ opinions: [...s.opinions, { ...e.opinion, expert: e.expert }] }));
      else if (e.type === "expert_failed") useDebate.setState((s) => ({ failed: [...s.failed, { expert: e.expert, round: e.round }] }));
      else if (e.type === "verdict") useDebate.setState({ verdict: e.verdict, status: "done" });
      else useDebate.setState({ status: "error", error: "server" });
    });
    if (mine() && useDebate.getState().status === "running") useDebate.setState({ status: "error", error: "server" });
  } catch (e) {
    if (mine()) useDebate.setState({ status: "error", error: e instanceof ApiError ? e.kind : "server" });
  }
  // The home banner: "Second opinion on the way" turns into "Your second opinion is ready".
  if (mine() && useSession.getState().pending === "waiting") {
    useSession.getState().setPending(useDebate.getState().status === "done" ? "ready" : null);
  }
}

/** Round answers by expert, in squad order. */
export const roundOf = (opinions: Opinion[], round: 1 | 2) => opinions.filter((o) => o.round === round);
