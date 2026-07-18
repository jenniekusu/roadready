export type IndicatorDirection = "left" | "right" | "off";

export interface ControllerState {
  steering: number;
  indicator: IndicatorDirection;
  braking: boolean;
  updatedAt: number;
}

declare global {
  var driveExaminerControllers: Map<string, ControllerState> | undefined;
}

const controllers = globalThis.driveExaminerControllers ?? new Map<string, ControllerState>();

if (process.env.NODE_ENV !== "production") {
  globalThis.driveExaminerControllers = controllers;
}

export function readController(session: string): ControllerState {
  return controllers.get(session) ?? {
    steering: 0,
    indicator: "off",
    braking: false,
    updatedAt: 0,
  };
}

export function writeController(session: string, next: Partial<ControllerState>) {
  const current = readController(session);
  const state: ControllerState = {
    steering: Math.max(-45, Math.min(45, Number(next.steering ?? current.steering))),
    indicator: next.indicator === "left" || next.indicator === "right" ? next.indicator : "off",
    braking: Boolean(next.braking),
    updatedAt: Date.now(),
  };
  controllers.set(session, state);
  return state;
}
