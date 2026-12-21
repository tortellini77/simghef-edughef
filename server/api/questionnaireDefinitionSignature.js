// Same canonical contract as the browser. Never trust browser-computed totals.
export function questionnaireDefinitionSignature(definition) {
  return JSON.stringify(
    (definition?.questions || []).map((q) => [
      q.id,
      q.kind,
      q.evaluationMode,
      q.audience,
      q.required,
      q.correctOptionValue,
      q.correctOptionValues,
      q.prompt,
      (q.options || []).map((o) => [o.value, o.score]),
    ]),
  );
}
