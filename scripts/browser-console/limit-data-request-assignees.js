/**
 * Data Request: limit the "Assignee" chosen at the Data governance step to
 * a fixed list of people, using only what forms already support.
 *
 * - The Assignee field becomes a dropdown of these names (instead of a
 *   picker of every user).
 * - The last step goes to the person chosen there (OPTION_USERS: each name
 *   points to that person's account) — the same mechanism that sends Data
 *   owner approval to each product's owner.
 *
 * Run in the browser console while signed in to TechHub as an admin (on any
 * TechHub page). Safe to run again: it rewrites the same field and step.
 * Requests already in progress keep the version they started with.
 *
 * A name that isn't found in Persons is left out and listed at the end;
 * fix it in DATA_ASSIGNEES and run again. To change the list later, edit
 * DATA_ASSIGNEES and run it again: the field and the step are rewritten to
 * exactly the people found.
 */
(async () => {
  const FORM_NAME = "Data Request";
  const FIELD_KEY = "assignee";
  const STEP_KEY = "assignee_task";

  // Names exactly as in Persons (Active Directory).
  const DATA_ASSIGNEES = [
    "Ghadah Khalid Alqahtani",
    "Hatoon Fahad Aloqaily",
    "Hessah Fahad Alsawed",
    "Nawaf Abdulmohsen Aljuhaimi",
    "Njoud Fahad Algifari",
    "Satheesh Sekar",
    "Saad Mohammed Alrukhaimi",
    "Sarah Saud Altukhayfi",
  ];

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
        data.error ||
        res.statusText;
      throw new Error(`${method} ${url} → ${res.status}: ${detail}`);
    }
    return data;
  }

  try {
    // 1. The form and its approval path.
    const { forms } = await api("GET", "/api/workflow/admin/forms");
    const form = forms.find((f) => f.name === FORM_NAME);
    if (!form) throw new Error(`No form named "${FORM_NAME}".`);
    const workflowId = form.workflowDefinition?.id;
    if (!workflowId) throw new Error(`"${FORM_NAME}" has no workflow.`);

    // 2. Match the names. Anyone not matched is left out and listed at
    //    the end, so the rule is set up with everyone who was found.
    const { people } = await api("POST", "/api/workflow/admin/people/resolve", {
      names: DATA_ASSIGNEES,
    });
    const found = people.filter((p) => p.status === "found");
    const missing = people
      .filter((p) => p.status !== "found")
      .map((p) =>
        p.status === "ambiguous"
          ? `${p.name}: ${p.count} people have this name`
          : p.status === "skipped"
            ? `${p.name}: can't get an account (${p.reason})`
            : `${p.name}: not found in Persons (check the spelling on /persons)`,
      );
    if (found.length === 0) {
      throw new Error(
        `Nothing changed — none of the names were found:\n- ${missing.join("\n- ")}`,
      );
    }
    const created = found.filter((p) => p.created).map((p) => p.name);
    if (created.length > 0) {
      console.info(`Accounts created for: ${created.join(", ")}`);
    }
    const names = found.map((p) => p.name);
    const options = Object.fromEntries(found.map((p) => [p.name, [p.userId]]));

    // 3. The last step goes to the person chosen in the field.
    const workflowUrl = `/api/workflow/admin/workflows/${workflowId}`;
    const { draft: workflowDraft } = await api("GET", `${workflowUrl}/draft`);
    const graph = workflowDraft.graphJson;
    const step = graph.steps.find((s) => s.key === STEP_KEY);
    if (!step) throw new Error(`The workflow has no step "${STEP_KEY}".`);
    step.config = {
      ...step.config,
      assignees: [{ kind: "OPTION_USERS", fieldKey: FIELD_KEY, options }],
    };
    await api("PUT", `${workflowUrl}/draft`, {
      start: graph.start,
      steps: graph.steps,
    });
    await api("POST", `${workflowUrl}/publish`);

    // 4. The field: a dropdown of exactly these people.
    const formUrl = `/api/workflow/admin/forms/${form.id}`;
    const { draft: formDraft } = await api("GET", `${formUrl}/draft`);
    const schema = formDraft.schemaJson;
    const field = schema.fields.find((f) => f.key === FIELD_KEY);
    if (!field) throw new Error(`The form has no field "${FIELD_KEY}".`);
    field.type = "DROPDOWN";
    field.config = { ...(field.config ?? {}), options: names };
    await api("PUT", `${formUrl}/draft`, {
      fields: schema.fields,
      perStepFieldState: schema.perStepFieldState,
    });
    await api("POST", `${formUrl}/publish`);

    console.table(
      found.map((p) => ({
        name: p.name,
        account: p.created ? "created" : "existing",
      })),
    );
    console.info(
      `Done. "${field.label}" now offers these ${names.length} people, and the "${step.name ?? STEP_KEY}" step goes to the one chosen.\n${location.origin}/workflows/admin/forms/${form.id}`,
    );
    if (missing.length > 0) {
      console.warn(
        `Left out (fix the name in DATA_ASSIGNEES and run again to add them):\n- ${missing.join("\n- ")}`,
      );
    }
  } catch (error) {
    console.error(error.message);
  }
})();
