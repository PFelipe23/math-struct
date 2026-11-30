export const verificationOperators = {
  "<=": "≤",
  "<": "<",
  ">=": "≥",
  ">": ">",
  "==": "=",
  "!=": "≠",
} as const;

export type VerificationOperator = keyof typeof verificationOperators;
export type VerificationOperand =
  | { mode: "expression"; expression: string }
  | { mode: "result"; target: string; missingTarget?: string };
export type VerificationSide = "left" | "right";
export const verificationSides = ["left", "right"] as const;
export const verificationSymbols = { left: "S", right: "R" } as const;

export function isVerificationOperator(value: unknown): value is VerificationOperator {
  return typeof value === "string" && Object.hasOwn(verificationOperators, value);
}

export function expressionOperand(expression = ""): VerificationOperand {
  return { mode: "expression", expression };
}

export interface VerificationOrigin {
  id: string;
  label: string;
  source?: string;
  scratch?: boolean;
}

export interface VerifiedOperand {
  quantity?: { n: number; u: string };
  origins: VerificationOrigin[];
  error?: string;
}

export interface VerificationReport {
  left: VerifiedOperand;
  right: VerifiedOperand;
  status: "pass" | "fail" | "indeterminate";
  ratio?: number;
  error?: string;
}
