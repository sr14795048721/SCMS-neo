import { SimRunOptions, SimRunResult, SimEvent } from "./types";

type Value = number | string | boolean;

type TokenKind = "number" | "string" | "ident" | "op" | "punct" | "eof";

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
}

interface LiteralExpr {
  kind: "literal";
  value: Value;
}
interface VariableExpr {
  kind: "variable";
  name: string;
}
interface UnaryExpr {
  kind: "unary";
  op: string;
  argument: Expr;
}
interface BinaryExpr {
  kind: "binary";
  op: string;
  left: Expr;
  right: Expr;
}
interface AssignExpr {
  kind: "assign";
  name: string;
  op: string;
  right: Expr;
}
interface UpdateExpr {
  kind: "update";
  name: string;
  op: string;
  prefix: boolean;
}
interface CallExpr {
  kind: "call";
  name: string;
  args: Expr[];
}

type Expr =
  | LiteralExpr
  | VariableExpr
  | UnaryExpr
  | BinaryExpr
  | AssignExpr
  | UpdateExpr
  | CallExpr;

interface BlockStmt {
  kind: "block";
  body: Stmt[];
}
interface ExpressionStmt {
  kind: "expression";
  expr: Expr;
}
interface DeclarationStmt {
  kind: "declaration";
  name: string;
  init?: Expr;
}
interface IfStmt {
  kind: "if";
  condition: Expr;
  then: Stmt;
  otherwise?: Stmt;
}
interface ForStmt {
  kind: "for";
  init?: Stmt;
  condition?: Expr;
  update?: Expr;
  body: Stmt;
}
interface WhileStmt {
  kind: "while";
  condition: Expr;
  body: Stmt;
}
interface ReturnStmt {
  kind: "return";
  value?: Expr;
}
interface JumpStmt {
  kind: "break" | "continue" | "empty";
}

type Stmt =
  | BlockStmt
  | ExpressionStmt
  | DeclarationStmt
  | IfStmt
  | ForStmt
  | WhileStmt
  | ReturnStmt
  | JumpStmt;

interface FunctionDef {
  name: string;
  params: string[];
  body: Stmt;
  line: number;
}

interface Program {
  functions: Map<string, FunctionDef>;
  globals: Stmt[];
  constants: Map<string, Value>;
}

const TYPE_WORDS = new Set([
  "void",
  "int",
  "long",
  "short",
  "char",
  "byte",
  "float",
  "double",
  "bool",
  "boolean",
  "String",
  "unsigned",
  "const",
  "auto"
]);

const ASSIGN_OPS = new Set(["=", "+=", "-=", "*=", "/=", "%="]);

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let line = 1;
  const length = source.length;

  while (index < length) {
    const char = source[index];

    if (char === "\n") {
      line += 1;
      index += 1;
      continue;
    }
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (char === "/" && source[index + 1] === "/") {
      while (index < length && source[index] !== "\n") {
        index += 1;
      }
      continue;
    }
    if (char === "/" && source[index + 1] === "*") {
      index += 2;
      while (index < length && !(source[index] === "*" && source[index + 1] === "/")) {
        if (source[index] === "\n") {
          line += 1;
        }
        index += 1;
      }
      index += 2;
      continue;
    }
    if (/[0-9]/.test(char) || (char === "." && /[0-9]/.test(source[index + 1] ?? ""))) {
      let raw = "";
      let dots = 0;
      while (index < length) {
        const current = source[index];
        if (/[0-9]/.test(current)) {
          raw += current;
          index += 1;
        } else if (current === "." && dots === 0) {
          dots += 1;
          raw += current;
          index += 1;
        } else {
          break;
        }
      }
      tokens.push({ kind: "number", value: raw, line });
      continue;
    }
    if (char === '"' || char === "'") {
      const quote = char;
      index += 1;
      let text = "";
      while (index < length && source[index] !== quote) {
        if (source[index] === "\\" && index + 1 < length) {
          const escaped = source[index + 1];
          text += escaped === "n" ? "\n" : escaped === "t" ? "\t" : escaped;
          index += 2;
          continue;
        }
        if (source[index] === "\n") {
          line += 1;
        }
        text += source[index];
        index += 1;
      }
      index += 1;
      tokens.push({ kind: "string", value: text, line });
      continue;
    }
    if (/[A-Za-z_]/.test(copyChar(char))) {
      let name = "";
      while (index < length && /[A-Za-z0-9_]/.test(copyChar(source[index]))) {
        name += source[index];
        index += 1;
      }
      tokens.push({ kind: "ident", value: name, line });
      continue;
    }

    const pair = source.slice(index, index + 2);
    const operators = ["==", "!=", "<=", ">=", "&&", "||", "++", "--", "+=", "-=", "*=", "/=", "%="];
    if (operators.includes(pair)) {
      tokens.push({ kind: "op", value: pair, line });
      index += 2;
      continue;
    }
    if ("+-*/%<>=!".includes(char)) {
      tokens.push({ kind: "op", value: char, line });
      index += 1;
      continue;
    }
    if ("{}()[];,.".includes(char)) {
      tokens.push({ kind: "punct", value: char, line });
      index += 1;
      continue;
    }
    index += 1;
  }

  tokens.push({ kind: "eof", value: "", line });
  return tokens;
}

function copyChar(value: string): string {
  return value;
}

class ParseFault extends Error {
  line: number;
  constructor(line: number) {
    super("Parse error");
    this.line = line;
  }
}

class Parser {
  private tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.pos] ?? this.tokens[this.tokens.length - 1];
  }

  private next(): Token {
    const token = this.peek();
    if (this.pos < this.tokens.length - 1) {
      this.pos += 1;
    }
    return token;
  }

  private is(value: string): boolean {
    return this.peek().value === value;
  }

  private eat(value: string): boolean {
    if (this.is(value)) {
      this.next();
      return true;
    }
    return false;
  }

  private expect(value: string): void {
    if (!this.eat(value)) {
      throw new ParseFault(this.peek().line);
    }
  }

  parseProgram(constants: Map<string, Value>): Program {
    const functions = new Map<string, FunctionDef>();
    const globals: Stmt[] = [];

    while (this.peek().kind !== "eof") {
      const line = this.peek().line;
      if (this.is(";")) {
        this.next();
        continue;
      }
      if (!TYPE_WORDS.has(this.peek().value)) {
        globals.push(this.parseStatement());
        continue;
      }

      while (TYPE_WORDS.has(this.peek().value)) {
        this.next();
      }
      const nameToken = this.peek();
      if (nameToken.kind !== "ident") {
        throw new ParseFault(nameToken.line);
      }
      const name = this.next().value;

      if (this.is("(")) {
        const params = this.parseParams();
        const body = this.parseBlock();
        functions.set(name, { name, params, body, line });
      } else {
        const init = this.eat("=") ? this.parseExpression() : undefined;
        this.expect(";");
        globals.push({ kind: "declaration", name, init });
      }
    }

    return { functions, globals, constants };
  }

  private parseParams(): string[] {
    this.expect("(");
    const params: string[] = [];
    while (!this.is(")") && this.peek().kind !== "eof") {
      let lastName = "";
      while (!this.is(",") && !this.is(")") && this.peek().kind !== "eof") {
        const token = this.next();
        if (token.kind === "ident") {
          lastName = token.value;
        }
      }
      if (lastName) {
        params.push(lastName);
      }
      this.eat(",");
    }
    this.expect(")");
    return params;
  }

  private parseBlock(): BlockStmt {
    this.expect("{");
    const body: Stmt[] = [];
    while (!this.is("}") && this.peek().kind !== "eof") {
      body.push(this.parseStatement());
    }
    this.expect("}");
    return { kind: "block", body };
  }

  private parseStatement(): Stmt {
    if (this.is("{")) {
      return this.parseBlock();
    }
    if (this.eat("if")) {
      this.expect("(");
      const condition = this.parseExpression();
      this.expect(")");
      const then = this.parseStatement();
      const otherwise = this.eat("else") ? this.parseStatement() : undefined;
      return { kind: "if", condition, then, otherwise };
    }
    if (this.eat("for")) {
      this.expect("(");
      const init = this.is(";") ? undefined : this.parseSimpleStatement();
      const condition = this.is(";") ? undefined : this.parseExpression();
      this.expect(";");
      const update = this.is(")") ? undefined : this.parseExpression();
      this.expect(")");
      const body = this.parseStatement();
      return { kind: "for", init, condition, update, body };
    }
    if (this.eat("while")) {
      this.expect("(");
      const condition = this.parseExpression();
      this.expect(")");
      const body = this.parseStatement();
      return { kind: "while", condition, body };
    }
    if (this.eat("return")) {
      const value = this.is(";") ? undefined : this.parseExpression();
      this.expect(";");
      return { kind: "return", value };
    }
    if (this.eat("break")) {
      this.expect(";");
      return { kind: "break" };
    }
    if (this.eat("continue")) {
      this.expect(";");
      return { kind: "continue" };
    }
    if (this.eat(";")) {
      return { kind: "empty" };
    }
    return this.parseSimpleStatement();
  }

  private parseSimpleStatement(): Stmt {
    if (TYPE_WORDS.has(this.peek().value)) {
      while (TYPE_WORDS.has(this.peek().value)) {
        this.next();
      }
      const name = this.next().value;
      const init = this.eat("=") ? this.parseExpression() : undefined;
      this.expect(";");
      return { kind: "declaration", name, init };
    }
    const expr = this.parseExpression();
    this.expect(";");
    return { kind: "expression", expr };
  }

  private parseExpression(): Expr {
    return this.parseAssignment();
  }

  private parseAssignment(): Expr {
    const left = this.parseOr();
    const token = this.peek();
    if (token.kind === "op" && ASSIGN_OPS.has(token.value)) {
      this.next();
      if (left.kind !== "variable") {
        throw new ParseFault(token.line);
      }
      return { kind: "assign", name: left.name, op: token.value, right: this.parseAssignment() };
    }
    return left;
  }

  private parseOr(): Expr {
    let expr = this.parseAnd();
    while (this.is("||")) {
      this.next();
      expr = { kind: "binary", op: "||", left: expr, right: this.parseAnd() };
    }
    return expr;
  }

  private parseAnd(): Expr {
    let expr = this.parseEquality();
    while (this.is("&&")) {
      this.next();
      expr = { kind: "binary", op: "&&", left: expr, right: this.parseEquality() };
    }
    return expr;
  }

  private parseEquality(): Expr {
    let expr = this.parseRelational();
    while (this.is("==") || this.is("!=")) {
      const op = this.next().value;
      expr = { kind: "binary", op, left: expr, right: this.parseRelational() };
    }
    return expr;
  }

  private parseRelational(): Expr {
    let expr = this.parseAdditive();
    while (this.is("<") || this.is(">") || this.is("<=") || this.is(">=")) {
      const op = this.next().value;
      expr = { kind: "binary", op, left: expr, right: this.parseAdditive() };
    }
    return expr;
  }

  private parseAdditive(): Expr {
    let expr = this.parseMultiplicative();
    while (this.is("+") || this.is("-")) {
      const op = this.next().value;
      expr = { kind: "binary", op, left: expr, right: this.parseMultiplicative() };
    }
    return expr;
  }

  private parseMultiplicative(): Expr {
    let expr = this.parseUnary();
    while (this.is("*") || this.is("/") || this.is("%")) {
      const op = this.next().value;
      expr = { kind: "binary", op, left: expr, right: this.parseUnary() };
    }
    return expr;
  }

  private parseUnary(): Expr {
    if (this.is("!") || this.is("-") || this.is("+")) {
      const op = this.next().value;
      return { kind: "unary", op, argument: this.parseUnary() };
    }
    if (this.is("++") || this.is("--")) {
      const op = this.next().value;
      const name = this.next().value;
      return { kind: "update", name, op, prefix: true };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    const expr = this.parsePrimary();
    if (this.is("++") || this.is("--")) {
      const op = this.next().value;
      if (expr.kind !== "variable") {
        throw new ParseFault(this.peek().line);
      }
      return { kind: "update", name: expr.name, op, prefix: false };
    }
    return expr;
  }

  private parsePrimary(): Expr {
    const token = this.peek();
    if (token.kind === "number") {
      this.next();
      return { kind: "literal", value: Number(token.value) };
    }
    if (token.kind === "string") {
      this.next();
      return { kind: "literal", value: token.value };
    }
    if (token.kind === "ident") {
      let name = this.next().value;
      while (this.is(".") && this.tokens[this.pos + 1]?.kind === "ident") {
        this.next();
        name = `${name}.${this.next().value}`;
      }
      if (this.is("(")) {
        const args = this.parseArgs();
        return { kind: "call", name, args };
      }
      return { kind: "variable", name };
    }
    if (this.eat("(")) {
      const inner = this.parseExpression();
      this.expect(")");
      return inner;
    }
    throw new ParseFault(token.line);
  }

  private parseArgs(): Expr[] {
    this.expect("(");
    const args: Expr[] = [];
    while (!this.is(")") && this.peek().kind !== "eof") {
      args.push(this.parseExpression());
      if (!this.eat(",")) {
        break;
      }
    }
    this.expect(")");
    return args;
  }
}

type Signal =
  | { type: "return"; value: Value }
  | { type: "break" }
  | { type: "continue" }
  | null;

class RuntimeFault extends Error {
  line: number;
  code: string;
  constructor(code: string, detail: string, line: number) {
    super(detail);
    this.code = code;
    this.line = line;
  }

  toError(): { line: number; code: string; detail: string } {
    return { line: this.line, code: this.code, detail: this.message };
  }
}

class Interpreter {
  private program: Program;
  private options: SimRunOptions;
  private scopes: Array<Map<string, Value>> = [];
  private events: SimEvent[] = [];
  private pendingSerial = "";
  private now = 0;
  private steps = 0;
  private maxSteps: number;
  private maxVirtualMs: number;
  private callDepth = 0;
  // Hardware-fidelity state: real boards remember pin modes and output levels,
  // and digitalRead on an OUTPUT pin returns the last written value.
  private pinModes = new Map<string, number>();
  private outputLevels = new Map<string, number>();
  private serialBegan = false;
  private warned = new Set<string>();

  constructor(program: Program, options: SimRunOptions) {
    this.program = program;
    this.options = options;
    this.maxSteps = Math.max(1000, options.maxSteps ?? 40000);
    // Real sketches keep running far beyond 6 seconds; 20 s gives enough
    // loop iterations for timing-accurate playback at 1x speed.
    this.maxVirtualMs = Math.max(100, options.maxVirtualMs ?? 20000);
  }

  private warnOnce(code: string): void {
    if (this.warned.has(code)) {
      return;
    }
    this.warned.add(code);
    this.flushSerial();
    this.events.push({ at: this.now, kind: "warn", code });
  }

  run(): SimRunResult {
    try {
      this.scopes.push(new Map());
      for (const [name, value] of this.program.constants) {
        this.scopes[0].set(name, value);
      }
      for (const statement of this.program.globals) {
        this.execute(statement);
      }
      this.invoke("setup", []);
      let guard = 0;
      while (this.now < this.maxVirtualMs && guard < 10000) {
        this.invoke("loop", []);
        guard += 1;
      }
      if (guard >= 10000 && this.now < this.maxVirtualMs) {
        throw new RuntimeFault("LoopLimit", "Loop budget exceeded", 0);
      }
      this.flushSerial();
      this.events.sort((a, b) => a.at - b.at);
      return { events: this.events, virtualMs: this.now };
    } catch (fault) {
      if (fault instanceof RuntimeFault) {
        return {
          events: this.events.sort((a, b) => a.at - b.at),
          error: fault.toError(),
          virtualMs: this.now
        };
      }
      return {
        events: this.events.sort((a, b) => a.at - b.at),
        error: { line: 0, code: "RuntimeError", detail: String(fault) },
        virtualMs: this.now
      };
    }
  }

  private tick(line: number): void {
    this.steps += 1;
    if (this.steps > this.maxSteps) {
      throw new RuntimeFault("StepLimit", "Instruction budget exceeded", line);
    }
  }

  private declare(name: string, value: Value): void {
    this.scopes[this.scopes.length - 1].set(name, value);
  }

  private lookup(name: string): Value {
    for (let index = this.scopes.length - 1; index >= 0; index -= 1) {
      if (this.scopes[index].has(name)) {
        return this.scopes[index].get(name) as Value;
      }
    }
    return 0;
  }

  private assign(name: string, value: Value): void {
    for (let index = this.scopes.length - 1; index >= 0; index -= 1) {
      if (this.scopes[index].has(name)) {
        this.scopes[index].set(name, value);
        return;
      }
    }
    this.declare(name, value);
  }

  private invoke(name: string, args: Value[]): Value {
    const definition = this.program.functions.get(name);
    if (!definition) {
      return 0;
    }
    if (this.callDepth > 24) {
      throw new RuntimeFault("CallDepth", "Call depth exceeded", definition.line);
    }
    this.callDepth += 1;
    this.scopes.push(new Map());
    definition.params.forEach((param, index) => {
      this.declare(param, args[index] ?? 0);
    });
    try {
      const signal = this.execute(definition.body);
      if (signal?.type === "return") {
        return signal.value;
      }
      return 0;
    } finally {
      this.scopes.pop();
      this.callDepth -= 1;
    }
  }

  private execute(statement: Stmt): Signal {
    this.tick(0);
    switch (statement.kind) {
      case "empty":
        return null;
      case "block": {
        for (const child of statement.body) {
          const signal = this.execute(child);
          if (signal) {
            return signal;
          }
        }
        return null;
      }
      case "expression":
        this.evaluate(statement.expr);
        return null;
      case "declaration":
        this.declare(statement.name, statement.init ? this.evaluate(statement.init) : 0);
        return null;
      case "return":
        return { type: "return", value: statement.value ? this.evaluate(statement.value) : 0 };
      case "break":
        return { type: "break" };
      case "continue":
        return { type: "continue" };
      case "if": {
        if (this.truthy(this.evaluate(statement.condition))) {
          return this.execute(statement.then);
        }
        return statement.otherwise ? this.execute(statement.otherwise) : null;
      }
      case "while": {
        let guard = 0;
        while (this.truthy(this.evaluate(statement.condition))) {
          const signal = this.execute(statement.body);
          if (signal?.type === "break") {
            break;
          }
          guard += 1;
          if (guard > 10000) {
            throw new RuntimeFault("LoopLimit", "Loop budget exceeded", 0);
          }
        }
        return null;
      }
      case "for": {
        this.scopes.push(new Map());
        try {
          if (statement.init) {
            this.execute(statement.init);
          }
          let guard = 0;
          while (!statement.condition || this.truthy(this.evaluate(statement.condition))) {
            const signal = this.execute(statement.body);
            if (signal?.type === "break") {
              break;
            }
            if (statement.update) {
              this.evaluate(statement.update);
            }
            guard += 1;
            if (guard > 10000) {
              throw new RuntimeFault("LoopLimit", "Loop budget exceeded", 0);
            }
          }
          return null;
        } finally {
          this.scopes.pop();
        }
      }
      default:
        return null;
    }
  }

  private truthy(value: Value): boolean {
    if (typeof value === "string") {
      return value.length > 0;
    }
    return Boolean(value);
  }

  private number(value: Value): number {
    if (typeof value === "number") {
      return value;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private evaluate(expression: Expr): Value {
    this.tick(0);
    switch (expression.kind) {
      case "literal":
        return expression.value;
      case "variable":
        return this.lookup(expression.name);
      case "unary": {
        const value = this.evaluate(expression.argument);
        if (expression.op === "!") {
          return this.truthy(value) ? 0 : 1;
        }
        if (expression.op === "-") {
          return -this.number(value);
        }
        return this.number(value);
      }
      case "update": {
        const current = this.number(this.lookup(expression.name));
        const next = expression.op === "++" ? current + 1 : current - 1;
        this.assign(expression.name, next);
        return expression.prefix ? next : current;
      }
      case "assign": {
        const next = this.evaluate(expression.right);
        if (expression.op === "=") {
          this.assign(expression.name, next);
          return next;
        }
        const current = this.number(this.lookup(expression.name));
        const value =
          expression.op === "+=" ? current + this.number(next)
          : expression.op === "-=" ? current - this.number(next)
          : expression.op === "*=" ? current * this.number(next)
          : expression.op === "/=" ? current / (this.number(next) || 1)
          : current % (this.number(next) || 1);
        this.assign(expression.name, value);
        return value;
      }
      case "binary": {
        if (expression.op === "&&") {
          return this.truthy(this.evaluate(expression.left)) && this.truthy(this.evaluate(expression.right)) ? 1 : 0;
        }
        if (expression.op === "||") {
          return this.truthy(this.evaluate(expression.left)) || this.truthy(this.evaluate(expression.right)) ? 1 : 0;
        }
        const left = this.evaluate(expression.left);
        const right = this.evaluate(expression.right);
        if (expression.op === "+") {
          if (typeof left === "string" || typeof right === "string") {
            return `${this.text(left)}${this.text(right)}`;
          }
          return this.number(left) + this.number(right);
        }
        const a = this.number(left);
        const b = this.number(right);
        switch (expression.op) {
          case "-":
            return a - b;
          case "*":
            return a * b;
          case "/":
            return b === 0 ? 0 : a / b;
          case "%":
            return b === 0 ? 0 : a % b;
          case "==":
            return a === b ? 1 : 0;
          case "!=":
            return a !== b ? 1 : 0;
          case "<":
            return a < b ? 1 : 0;
          case ">":
            return a > b ? 1 : 0;
          case "<=":
            return a <= b ? 1 : 0;
          case ">=":
            return a >= b ? 1 : 0;
          default:
            return 0;
        }
      }
      case "call":
        return this.call(expression.name, expression.args.map((arg) => this.evaluate(arg)));
      default:
        return 0;
    }
  }

  private text(value: Value): string {
    if (typeof value === "string") {
      return value;
    }
    return String(value);
  }

  private resolvePin(value: Value): string {
    if (typeof value === "string" && /^[Aa]\d+$/.test(value)) {
      return value.toUpperCase();
    }
    const pin = this.number(value);
    if (this.options.board === "kzb") {
      if (pin === 7) {
        return "P7";
      }
      if (pin === 39) {
        return "GPIO39";
      }
      return `P${pin}`;
    }
    return `D${pin}`;
  }

  private input(pin: string, fallback: number): number {
    const value = this.options.inputs?.[pin];
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
  }

  private flushSerial(): void {
    if (this.pendingSerial.length > 0) {
      this.events.push({ at: this.now, kind: "serial", text: this.pendingSerial });
      this.pendingSerial = "";
    }
  }

  private call(name: string, args: Value[]): Value {
    if (name.startsWith("Serial.")) {
      const method = name.slice(7);
      if (method === "begin") {
        this.serialBegan = true;
        return 0;
      }
      // A real board prints nothing until Serial.begin() has run.
      if (!this.serialBegan && (method === "print" || method === "println")) {
        this.warnOnce("serial_no_begin");
        return 0;
      }
      if (method === "print") {
        this.pendingSerial += args.map((arg) => this.text(arg)).join("");
        return 0;
      }
      if (method === "println") {
        this.pendingSerial += args.map((arg) => this.text(arg)).join("");
        this.events.push({ at: this.now, kind: "serial", text: this.pendingSerial });
        this.pendingSerial = "";
        return 0;
      }
      return 0;
    }

    switch (name) {
      case "pinMode": {
        const pin = this.resolvePin(args[0] ?? 0);
        const mode = Math.round(this.number(args[1] ?? 0));
        // Real AVR defaults every pin to INPUT on power-up.
        this.pinModes.set(pin, mode === 2 ? 2 : mode === 1 ? 1 : 0);
        return 0;
      }
      case "begin":
        // Serial.begin marks the UART as ready, exactly like real hardware.
        this.serialBegan = true;
        return 0;
      case "noTone":
        return 0;
      case "digitalWrite": {
        const pin = this.resolvePin(args[0] ?? 0);
        const value = this.truthy(args[1] ?? 0) ? 1 : 0;
        this.outputLevels.set(pin, value);
        this.events.push({ at: this.now, kind: "pin", pin, value });
        return 0;
      }
      case "digitalRead": {
        const pin = this.resolvePin(args[0] ?? 0);
        let value: number;
        const mode = this.pinModes.get(pin) ?? 0;
        if (mode === 1) {
          // OUTPUT pins read back their own level, like a real AVR.
          value = this.outputLevels.get(pin) ?? 0;
        } else if ((this.options.inputs?.[pin] ?? 0) > 0) {
          // Button pulls the pin to GND: reads LOW regardless of pull-up.
          value = 0;
        } else if (mode === 2) {
          // INPUT_PULLUP: internal pull-up holds the pin HIGH.
          value = 1;
        } else {
          // Plain INPUT with no external pull resistor: the pin floats and
          // reads random values. Real hardware behaves exactly the same.
          value = Math.random() < 0.5 ? 0 : 1;
          this.warnOnce("pin_float");
        }
        this.events.push({ at: this.now, kind: "pin", pin, value });
        return value;
      }
      case "analogRead": {
        const pin = this.resolvePin(args[0] ?? 0);
        return this.input(pin, 512);
      }
      case "analogWrite": {
        const pin = this.resolvePin(args[0] ?? 0);
        const raw = this.number(args[1] ?? 0);
        const value = Math.max(0, Math.min(255, Math.round(raw)));
        if (this.options.board !== "kzb" && !UNO_PWM_PINS.has(pin)) {
          // Real UNO: analogWrite on a non-PWM pin falls back to a plain
          // digital switch (HIGH above ~127, LOW otherwise).
          const level = value > 127 ? 1 : 0;
          this.outputLevels.set(pin, level);
          this.events.push({ at: this.now, kind: "pin", pin, value: level });
          this.warnOnce("no_pwm");
          return 0;
        }
        this.events.push({ at: this.now, kind: "analog", pin, value });
        return 0;
      }
      case "delay":
        this.now += Math.max(0, this.number(args[0] ?? 0));
        return 0;
      case "delayMicroseconds":
        this.now += Math.max(0, this.number(args[0] ?? 0)) / 1000;
        return 0;
      case "millis":
        return this.now;
      case "micros":
        return this.now * 1000;
      case "map": {
        const value = this.number(args[0]);
        const inMin = this.number(args[1]);
        const inMax = this.number(args[2]);
        const outMin = this.number(args[3]);
        const outMax = this.number(args[4]);
        if (inMax === inMin) {
          return outMin;
        }
        return ((value - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin;
      }
      case "constrain":
        return Math.max(this.number(args[1]), Math.min(this.number(args[2]), this.number(args[0])));
      case "abs":
        return Math.abs(this.number(args[0]));
      case "min":
        return Math.min(this.number(args[0]), this.number(args[1]));
      case "max":
        return Math.max(this.number(args[0]), this.number(args[1]));
      case "pow":
        return Math.pow(this.number(args[0]), this.number(args[1]));
      case "sqrt":
        return Math.sqrt(this.number(args[0]));
      case "random": {
        const min = this.number(args[0]);
        const max = args.length > 1 ? this.number(args[1]) : min;
        const low = args.length > 1 ? min : 0;
        const high = args.length > 1 ? max : min;
        return low + Math.floor(Math.random() * Math.max(1, high - low));
      }
      case "rgbWrite": {
        const clamp = (value: Value) => Math.max(0, Math.min(255, Math.round(this.number(value))));
        this.events.push({
          at: this.now,
          kind: "rgb",
          r: clamp(args[0] ?? 0),
          g: clamp(args[1] ?? 0),
          b: clamp(args[2] ?? 0)
        });
        return 0;
      }
      case "tone": {
        const frequency = this.number(args[1] ?? 440);
        const duration = args.length > 2 ? this.number(args[2]) : 100;
        this.events.push({ at: this.now, kind: "buzzer", on: true, frequency });
        this.events.push({ at: this.now + duration, kind: "buzzer", on: false });
        return 0;
      }
      default:
        if (!this.program.functions.has(name)) {
          // A misspelled API would otherwise vanish silently and leave the
          // learner staring at a board that never reacts.
          this.warnOnce("unknown_call");
          return 0;
        }
        return this.invoke(name, args);
    }
  }
}

function stripDirectives(source: string, constants: Map<string, Value>): string {
  return source
    .split("\n")
    .map((line) => {
      const match = /^\s*#define\s+([A-Za-z_]\w*)\s+(.+)$/.exec(line);
      if (!match) {
        // Other preprocessor lines (#include, #pragma ...) mean nothing to the
        // simulated subset; drop them instead of failing the whole parse.
        return /^\s*#/.test(line) ? "" : line;
      }
      const raw = match[2].trim();
      const parsed = /^-?\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : raw;
      constants.set(match[1], parsed);
      return "";
    })
    .join("\n");
}

/**
 * Tier-1 mini VM. Supports the Arduino C subset used by entry lessons:
 * setup/loop, variables, if/else, for/while, ~20 built-in APIs and serial output.
 */

// Only these UNO pins are hardware-PWM capable (AVR timers). Writing an
// analog value anywhere else behaves like a digital switch on real hardware.
const UNO_PWM_PINS = new Set(["D3", "D5", "D6", "D9", "D10", "D11"]);

export function runL1(code: string, options: SimRunOptions = {}): SimRunResult {
  const constants = new Map<string, Value>([
    ["HIGH", 1],
    ["LOW", 0],
    ["INPUT", 0],
    ["OUTPUT", 1],
    ["INPUT_PULLUP", 2],
    ["LED_BUILTIN", 13],
    ["true", 1],
    ["false", 0],
    ["A0", "A0"],
    ["A1", "A1"],
    ["A2", "A2"],
    ["A3", "A3"],
    ["A4", "A4"],
    ["A5", "A5"]
  ]);
  try {
    const tokens = tokenize(stripDirectives(code, constants));
    const program = new Parser(tokens).parseProgram(constants);
    return new Interpreter(program, options).run();
  } catch (fault) {
    const line = fault instanceof ParseFault ? fault.line : 0;
    return {
      events: [],
      error: {
        line,
        code: "ParseError",
        detail: "The code could not be parsed"
      },
      virtualMs: 0
    };
  }
}
