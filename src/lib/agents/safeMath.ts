/**
 * A small, safe calculator for the agent's `check_arithmetic` tool. It parses the text itself and never uses eval or
 * Function, so the model cannot run code through it. Numbers, + - * / ^, brackets, constants (pi, e) and functions:
 * sqrt, abs, exp, ln, log10, sin, cos, tan (angles in RADIANS; use deg(x) to turn degrees into radians).
 * Scientific notation such as 3e8 or 6.63e-34 is supported.
 */

type Token = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

const FUNCS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log10: Math.log10,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  deg: (x) => (x * Math.PI) / 180,
};
/** Extra functions for Mathematics answers only (option `maths`), so step names used by the science solvers stay valid. */
const MATHS_FUNCS: Record<string, (x: number) => number> = {
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sec: (x) => 1 / Math.cos(x),
  cosec: (x) => 1 / Math.sin(x),
  cot: (x) => 1 / Math.tan(x),
  fact: (n) => {
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new Error("fact needs a whole number from 0 to 100");
    let v = 1;
    for (let i = 2; i <= n; i++) v *= i;
    return v;
  },
};
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E };

export const MAX_EXPRESSION_LENGTH = 200;

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t") {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw new Error(`Bad number at position ${i}`);
      out.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-zA-Z]/.test(c)) {
      const m = /^[a-zA-Z][a-zA-Z0-9_]*/.exec(src.slice(i))!;
      out.push({ t: "id", v: m[0].toLowerCase() });
      i += m[0].length;
    } else if ("+-*/^()".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
    } else if (c === "×") {
      out.push({ t: "op", v: "*" });
      i++;
    } else if (c === "÷") {
      out.push({ t: "op", v: "/" });
      i++;
    } else {
      throw new Error(`Unexpected character "${c}"`);
    }
  }
  return out;
}

class Parser {
  private i = 0;
  constructor(
    private tokens: Token[],
    private vars: Record<string, number> = {},
    private funcs: Record<string, (x: number) => number> = FUNCS,
  ) {}

  parse(): number {
    const v = this.expr();
    if (this.i < this.tokens.length) throw new Error("Unexpected text after the expression");
    return v;
  }

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }
  private isOp(v: string): boolean {
    const t = this.peek();
    return !!t && t.t === "op" && t.v === v;
  }

  // expr = term (("+" | "-") term)*
  private expr(): number {
    let v = this.term();
    while (this.isOp("+") || this.isOp("-")) {
      const op = (this.tokens[this.i++] as { v: string }).v;
      const r = this.term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }

  // term = unary (("*" | "/") unary)*   (implicit multiplication is NOT allowed: it hides mistakes)
  private term(): number {
    let v = this.unary();
    while (this.isOp("*") || this.isOp("/")) {
      const op = (this.tokens[this.i++] as { v: string }).v;
      const r = this.unary();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }

  private unary(): number {
    if (this.isOp("-")) {
      this.i++;
      return -this.unary();
    }
    if (this.isOp("+")) {
      this.i++;
      return this.unary();
    }
    return this.power();
  }

  // power = atom ("^" unary)?   right-associative, and -2^2 = -(2^2)
  private power(): number {
    const base = this.atom();
    if (this.isOp("^")) {
      this.i++;
      return Math.pow(base, this.unary());
    }
    return base;
  }

  private atom(): number {
    const t = this.peek();
    if (!t) throw new Error("The expression ends too soon");
    this.i++;
    if (t.t === "num") return t.v;
    if (t.t === "id") {
      if (this.isOp("(")) {
        const fn = Object.prototype.hasOwnProperty.call(this.funcs, t.v) ? this.funcs[t.v] : undefined;
        if (!fn) throw new Error(`Unknown function "${t.v}"`);
        this.i++;
        const arg = this.expr();
        if (!this.isOp(")")) throw new Error("Missing closing bracket");
        this.i++;
        return fn(arg);
      }
      if (Object.prototype.hasOwnProperty.call(this.vars, t.v)) return this.vars[t.v];
      if (t.v in CONSTS) return CONSTS[t.v];
      throw new Error(`Unknown name "${t.v}"`);
    }
    if (t.v === "(") {
      const v = this.expr();
      if (!this.isOp(")")) throw new Error("Missing closing bracket");
      this.i++;
      return v;
    }
    throw new Error(`Unexpected "${t.v}"`);
  }
}

/** Value of the expression, or throws an Error with a short plain message. Never returns NaN or Infinity. */
export function evaluate(expression: string, vars: Record<string, number> = {}, opts: { maths?: boolean } = {}): number {
  if (expression.length > (opts.maths ? 2 * MAX_EXPRESSION_LENGTH : MAX_EXPRESSION_LENGTH)) throw new Error("The expression is too long");
  const v = new Parser(tokenize(expression), vars, opts.maths ? { ...FUNCS, ...MATHS_FUNCS } : FUNCS).parse();
  if (!Number.isFinite(v)) throw new Error("The result is not a finite number (division by zero or overflow)");
  return v;
}

/** Names a step may define: letters, digits, _; not a function or constant; at most 20 characters. Compared in lower case. */
export function validName(name: string): boolean {
  const n = name.toLowerCase();
  return /^[a-z][a-z0-9_]{0,19}$/.test(n) && !(n in FUNCS) && !(n in CONSTS);
}

/** True when `a` and `b` agree within a relative tolerance (default 1%): how a numerical answer is compared. */
export function closeTo(a: number, b: number, relTol = 0.01): boolean {
  if (a === b) return true;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return scale === 0 ? true : Math.abs(a - b) / scale <= relTol;
}
