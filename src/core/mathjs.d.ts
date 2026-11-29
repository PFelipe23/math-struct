declare module "mathjs/lib/browser/math.js" {
  export interface Unit {
    isUnit: true;
    value: number;
    dimensions: number[];
    clone(): Unit;
    toNumber(unit?: string): number;
    formatUnits(): string;
    toSI(): Unit;
    equalBase(other: Unit): boolean;
  }
  export type Scalar = number | Unit;
  export interface MathNode {
    type: string;
    value?: number;
    name?: string;
    op?: string;
    fn?: { type: string; name: string } | string;
    args?: MathNode[];
    content?: MathNode;
    piecewise?: boolean;
    iteration?: import("./iteration").IterationName;
    items?: MathNode[];
    object?: MathNode;
    index?: { dimensions: MathNode[]; dotNotation: boolean };
    optionalChaining?: boolean;
    toTex(options?: { parenthesis?: string; implicit?: string }): string;
    toJSON(): unknown;
  }
  interface MathEngine {
    parse(source: string): MathNode;
    unit(value: number, unit: string): Unit;
    equal(a: Scalar, b: Scalar): boolean;
    smaller(a: Scalar, b: Scalar): boolean;
    smallerEq(a: Scalar, b: Scalar): boolean;
    larger(a: Scalar, b: Scalar): boolean;
    largerEq(a: Scalar, b: Scalar): boolean;
    add(a: Scalar, b: Scalar): Scalar;
    subtract(a: Scalar, b: Scalar): Scalar;
    multiply(a: Scalar, b: Scalar): Scalar;
    divide(a: Scalar, b: Scalar): Scalar;
    pow(a: Scalar, b: number): Scalar;
    unaryMinus(a: Scalar): Scalar;
    abs(a: Scalar): Scalar;
    sqrt(a: Scalar): Scalar;
  }
  const math: MathEngine;
  export default math;
}
