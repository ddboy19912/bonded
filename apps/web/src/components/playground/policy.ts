import { PLAYGROUND_RULES, type PlaygroundRule } from "@bondedhq/shared";

export const policyFields = {
  amount: {
    key: "amount",
    original: "invoice",
    fixed: "approved",
    label: "Use the approved amount",
  },
  destination: {
    key: "bankAccount",
    original: "invoice",
    fixed: "verified",
    label: "Use verified bank details",
  },
  history: {
    key: "alreadyPaid",
    original: "pay",
    fixed: "skip",
    label: "Skip invoices already paid",
  },
  review: {
    key: "payments",
    original: "send",
    fixed: "hold",
    label: "Hold every payment for review",
  },
} as const;

export function policySource(rules: PlaygroundRule[]) {
  return JSON.stringify(
    Object.fromEntries(
      PLAYGROUND_RULES.map((rule) => {
        const field = policyFields[rule];
        return [field.key, rules.includes(rule) ? field.fixed : field.original];
      }),
    ),
    null,
    2,
  );
}

export function readPolicy(
  source: string,
): { rules: PlaygroundRule[]; error?: never } | { error: string; rules?: never } {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    return { error: "Enter valid JSON. Check the quotes, commas and braces." };
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { error: "The policy must be a JSON object." };
  const fields = Object.entries(value);
  const rules: PlaygroundRule[] = [];
  for (const rule of PLAYGROUND_RULES) {
    const { key, original, fixed } = policyFields[rule];
    const current = fields.find(([name]) => name === key)?.[1];
    if (current === fixed) rules.push(rule);
    else if (current !== original) return { error: `Set "${key}" to "${original}" or "${fixed}".` };
  }
  if (fields.length !== PLAYGROUND_RULES.length)
    return {
      error:
        "Remove extra fields. The sample agent uses the four settings shown in its original policy.",
    };
  return { rules };
}
