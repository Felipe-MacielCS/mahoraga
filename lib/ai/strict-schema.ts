import { z } from "zod";

// Strict structured-output modes accept a subset of JSON Schema: every
// property must be required, objects must be closed, and length and count
// keywords are often refused (research.md §R2). This sends the simpler
// schema; Zod still enforces every limit when the response is parsed.

const DROPPED = new Set([
  "maxLength",
  "minLength",
  "maxItems",
  "minItems",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "format",
  "pattern",
  "$schema",
]);

type Json = { [key: string]: unknown };

function nullable(node: unknown): unknown {
  if (node && typeof node === "object" && Array.isArray((node as Json).anyOf)) {
    const anyOf = (node as Json).anyOf as unknown[];
    return anyOf.some((option) => (option as Json)?.type === "null") ? node : { anyOf: [...anyOf, { type: "null" }] };
  }
  return { anyOf: [node, { type: "null" }] };
}

function simplify(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(simplify);
  if (!node || typeof node !== "object") return node;
  const out: Json = {};
  for (const [key, value] of Object.entries(node as Json)) {
    if (DROPPED.has(key)) continue;
    out[key] = key === "properties" ? value : simplify(value);
  }
  if (out.type === "object" && out.properties && typeof out.properties === "object") {
    const required = new Set((out.required as string[] | undefined) ?? []);
    const properties: Json = {};
    for (const [name, child] of Object.entries(out.properties as Json)) {
      const simplified = simplify(child);
      properties[name] = required.has(name) ? simplified : nullable(simplified);
    }
    out.properties = properties;
    out.required = Object.keys(properties);
    out.additionalProperties = false;
  }
  return out;
}

export function toStrictJsonSchema(schema: z.ZodType): Json {
  return simplify(z.toJSONSchema(schema, { io: "input", unrepresentable: "any" })) as Json;
}

/** Strict modes return null for an optional field left out; Zod's optional() wants it absent. */
export function dropNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dropNulls);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Json)
      .filter(([, child]) => child !== null)
      .map(([key, child]) => [key, dropNulls(child)]),
  );
}
