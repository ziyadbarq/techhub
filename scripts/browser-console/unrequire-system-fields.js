/**
 * Let people submit again after "Required" was turned on for an
 * automatically filled field (such as "Requester line manager").
 *
 * Automatically filled fields (requester name, email, line manager…) are
 * not answers the requester types, so the form can't treat them as
 * required: with "Required" on, the submit button refuses everyone, even
 * people who do have a manager. The server never enforced it either.
 *
 * This turns "Required" off on those fields only, in the forms listed in
 * FORM_NAMES, and republishes each form. Nothing else in the form changes.
 *
 * Run in the browser console while signed in to TechHub as an admin (on any
 * TechHub page). Safe to run again.
 *
 * A form with an unpublished draft is skipped (publishing it would also
 * publish whatever else is in that draft). Publish or discard the draft in
 * the editor first, or set PUBLISH_EXISTING_DRAFT to true.
 */
(async () => {
  const FORM_NAMES = ["Access Management"];
  const PUBLISH_EXISTING_DRAFT = false;

  const SYSTEM_FILLED = new Set(["SYSTEM_FIELD", "COMPUTED"]);

  async function api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail =
        data.errors?.join("; ") ||
        data.issues
          ?.map((i) => `${i.path?.join(".")}: ${i.message}`)
          .join("; ") ||
        data.message ||
        data.error ||
        res.statusText;
      throw new Error(`${method} ${url} → ${res.status}: ${detail}`);
    }
    return data;
  }

  const results = [];
  const { forms } = await api("GET", "/api/workflow/admin/forms").catch(
    (error) => {
      console.error(error.message);
      return { forms: null };
    },
  );
  if (!forms) return;

  for (const name of FORM_NAMES) {
    try {
      const listed = forms.find((f) => f.name === name);
      if (!listed) throw new Error("no form with this name");
      const formUrl = `/api/workflow/admin/forms/${listed.id}`;

      const { form } = await api("GET", formUrl);
      const hasDraft = form.versions.some((v) => v.status === "DRAFT");
      if (hasDraft && !PUBLISH_EXISTING_DRAFT) {
        results.push({
          form: name,
          result:
            "SKIPPED: it has an unpublished draft — publish or discard it in the editor, then run again",
        });
        continue;
      }

      // The draft (a copy of the published form when there is none).
      const { draft } = await api("GET", `${formUrl}/draft`);
      const schema = draft.schemaJson;
      const fixed = (schema.fields ?? []).filter(
        (f) => f.required && SYSTEM_FILLED.has(f.type),
      );
      if (fixed.length === 0) {
        results.push({ form: name, result: "Nothing to change" });
        continue;
      }

      for (const f of fixed) delete f.required;
      await api("PUT", `${formUrl}/draft`, {
        fields: schema.fields,
        perStepFieldState: schema.perStepFieldState,
      });
      await api("POST", `${formUrl}/publish`);
      results.push({
        form: name,
        result: `Required turned off on: ${fixed.map((f) => f.label).join(", ")} — published`,
      });
    } catch (error) {
      results.push({ form: name, result: `FAILED: ${error.message}` });
    }
  }

  console.table(results);
})();
