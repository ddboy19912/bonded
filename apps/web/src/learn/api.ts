import type { ApiField, ApiParam, Lesson } from "./types";

/**
 * What a name in the reader's code is, for the editor's hover and suggestions: the parameters of
 * the lesson's function (by position, so it still works if the reader renames them), their
 * fields, and the starter's constants. Pure, so the editor glue stays thin.
 */

/** The reader's names for the function's parameters, in order. Falls back to the lesson's own. */
export function paramNames(lesson: Lesson, code: string): string[] {
  const own = lesson.api.params.map((p) => p.name);
  const m = new RegExp(`function\\s+${lesson.entry}\\s*\\(([^)]*)\\)`).exec(code);
  if (!m) return own;
  const names = m[1]!.split(",").map((n) => n.trim().replace(/\s*=.*$/, ""));
  return own.map((name, i) => (/^[A-Za-z_$][\w$]*$/.test(names[i] ?? "") ? names[i]! : name));
}

/** The parameter a name stands for in this code, if any. */
export function paramFor(lesson: Lesson, code: string, name: string): ApiParam | undefined {
  const i = paramNames(lesson, code).indexOf(name);
  return i < 0 ? undefined : lesson.api.params[i];
}

export type Described =
  | { kind: "fn"; name: string; params: ApiParam[] }
  | { kind: "param"; name: string; param: ApiParam }
  | { kind: "field"; owner: ApiParam; field: ApiField }
  | { kind: "const"; field: ApiField };

/**
 * What `word` is, given the name before its dot (`object`, if any). Hovering `filerId` in
 * `filing.filerId` gives the field; hovering `filing` gives the parameter and its shape.
 */
export function describe(
  lesson: Lesson,
  code: string,
  word: string,
  object?: string,
): Described | undefined {
  if (object) {
    const owner = paramFor(lesson, code, object);
    const field = owner?.fields?.find((f) => f.name === word);
    return owner && field ? { kind: "field", owner, field } : undefined;
  }
  if (word === lesson.entry) return { kind: "fn", name: word, params: lesson.api.params };
  const param = paramFor(lesson, code, word);
  if (param) return { kind: "param", name: word, param };
  const c = lesson.api.consts.find((f) => f.name === word);
  return c ? { kind: "const", field: c } : undefined;
}

/** The signature line for a hover, the way a code editor shows it. */
export function signature(d: Described): string {
  if (d.kind === "fn")
    return `function ${d.name}(${d.params.map((p) => `${p.name}: ${p.shape ?? p.type}`).join(", ")}): void`;
  if (d.kind === "param") return `(parameter) ${d.name}: ${d.param.shape ?? d.param.type}`;
  if (d.kind === "const") return `const ${d.field.name}: ${d.field.type}`;
  const f = d.field;
  const method = /^\(.*\) =>/.exec(f.type);
  if (method) {
    const [args, ret] = f.type.split(" => ");
    return `(method) ${d.owner.shape}.${f.name}${args}: ${ret}`;
  }
  return `(property) ${d.owner.shape}.${f.name}: ${f.type}`;
}

/** A shape written out as an interface, e.g. "interface Filing {\n  form: string;\n}". */
export function shapeOf(p: ApiParam): string {
  if (!p.fields?.length) return "";
  const body = p.fields.map((f) => {
    const m = /^\((.*)\) => (.*)$/.exec(f.type);
    return m ? `  ${f.name}(${m[1]}): ${m[2]};` : `  ${f.name}: ${f.type};`;
  });
  return `interface ${p.shape ?? p.name} {\n${body.join("\n")}\n}`;
}

/** Suggestions after `object.`: the fields of the parameter it stands for. */
export function membersOf(lesson: Lesson, code: string, object: string): ApiField[] {
  return paramFor(lesson, code, object)?.fields ?? [];
}
