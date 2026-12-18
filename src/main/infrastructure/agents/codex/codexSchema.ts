type Schema = Record<string, unknown>;

const isObject = (value: unknown): value is Schema => !!value && typeof value === 'object' && !Array.isArray(value);

const eachValue = (value: Schema): Schema =>
  Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, strictSchema(inner)]));

// Why: OpenAI refuses a schema whose objects do not name every property as required and close the rest.
export function strictSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(strictSchema);
  if (!isObject(schema)) return schema;
  const { properties, ...rest } = schema;
  if (!isObject(properties) && schema.type !== 'object') return eachValue(schema);
  const known = isObject(properties) ? properties : {};
  return {
    ...eachValue(rest),
    properties: eachValue(known),
    required: Object.keys(known),
    additionalProperties: false,
  };
}
