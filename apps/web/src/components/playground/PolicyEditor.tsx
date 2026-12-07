import { lazy, Suspense } from "react";
import { Code2, SlidersHorizontal } from "lucide-react";
import { PLAYGROUND_RULES, type PlaygroundRule } from "@bondedhq/shared";
import { policyFields, policySource, readPolicy } from "./policy";

const CodeEditor = lazy(() => import("../code-editor").then((m) => ({ default: m.CodeEditor })));

export function PolicyEditor({
  rule,
  source,
  code,
  busy,
  onSource,
  onCode,
}: {
  rule: PlaygroundRule;
  source: string;
  code: boolean;
  busy: boolean;
  onSource: (v: string) => void;
  onCode: (v: boolean) => void;
}) {
  const parsed = readPolicy(source);
  const field = policyFields[rule];
  const toggle = (id: PlaygroundRule, checked: boolean) => {
    if (!parsed.rules) return;
    onSource(policySource(checked ? [...parsed.rules, id] : parsed.rules.filter((r) => r !== id)));
  };
  function option(id: PlaygroundRule) {
    return (
      <label className="lab-option" key={id}>
        <input
          type="checkbox"
          checked={parsed.rules?.includes(id) ?? false}
          onChange={(e) => toggle(id, e.target.checked)}
        />
        {policyFields[id].label}
      </label>
    );
  }
  return (
    <div className="lab-editor" id="lab-policy" inert={busy} aria-busy={busy}>
      <div className="lab-editor-top">
        <b>Payment policy</b>
        <div className="lab-switch" aria-label="Policy editor mode">
          <button
            type="button"
            aria-pressed={!code}
            disabled={!!parsed.error}
            onClick={() => onCode(false)}
          >
            <SlidersHorizontal size={14} /> Rules
          </button>
          <button type="button" aria-pressed={code} onClick={() => onCode(true)}>
            <Code2 size={15} /> Code
          </button>
        </div>
      </div>
      {code ? (
        <>
          <div className="lab-code">
            <div>agent.policy.json</div>
            <Suspense fallback={<p>Opening editor…</p>}>
              <CodeEditor
                label="Agent payment policy JSON"
                language="js"
                minHeight="146px"
                value={source}
                onChange={onSource}
                invalid={!!parsed.error}
              />
            </Suspense>
          </div>
          <p className="lab-note">
            Try setting <code>{field.key}</code> to <code>"{field.fixed}"</code>.
          </p>
          {parsed.error && (
            <p className="lab-error" role="alert">
              {parsed.error}{" "}
              <button onClick={() => onSource(policySource([]))}>Restore original policy</button>
            </p>
          )}
        </>
      ) : (
        <>
          {option(rule)}
          <details>
            <summary>Other payment rules</summary>
            {PLAYGROUND_RULES.filter((r) => r !== rule).map(option)}
          </details>
        </>
      )}
    </div>
  );
}
