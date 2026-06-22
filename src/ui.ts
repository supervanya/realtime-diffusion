import type { Filter, FilterControl, ParamValues } from "./types.ts";

/** Default param values for a filter, derived from its control defaults. */
export function defaultParams(filter: Filter): ParamValues {
  const params: ParamValues = {};
  for (const control of filter.controls ?? []) {
    params[control.id] = control.default;
  }
  return params;
}

/** Render the clickable list of available filters. */
export function renderFilterList(
  container: HTMLElement,
  filters: Filter[],
  activeId: string,
  onSelect: (filter: Filter) => void,
): void {
  container.replaceChildren();
  for (const filter of filters) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "filter-list__item";
    button.textContent = filter.name;
    button.title = filter.description ?? filter.name;
    button.setAttribute("aria-pressed", String(filter.id === activeId));
    button.addEventListener("click", () => onSelect(filter));
    container.append(button);
  }
}

/** Highlight the active filter in an already-rendered list. */
export function setActiveFilter(container: HTMLElement, activeId: string, filters: Filter[]): void {
  const buttons = [...container.querySelectorAll<HTMLButtonElement>(".filter-list__item")];
  buttons.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(filters[index]?.id === activeId));
  });
}

/**
 * Build the controls panel for a filter. Mutates `params` in place as the user
 * interacts and calls `onChange` after each change.
 */
export function renderControls(
  container: HTMLElement,
  filter: Filter,
  params: ParamValues,
  onChange: () => void,
): void {
  container.replaceChildren();
  const controls = filter.controls ?? [];
  if (controls.length === 0) {
    const empty = document.createElement("p");
    empty.className = "controls__empty";
    empty.textContent = "No adjustable settings for this filter.";
    container.append(empty);
    return;
  }
  for (const control of controls) {
    container.append(buildControl(control, params, onChange));
  }
}

function buildControl(
  control: FilterControl,
  params: ParamValues,
  onChange: () => void,
): HTMLElement {
  // Text controls (e.g. the prompt) collapse into a click-to-open <details>.
  if (control.type === "text") {
    return buildTextControl(control, params, onChange);
  }

  const wrapper = document.createElement("label");
  wrapper.className = "control";

  const labelRow = document.createElement("span");
  labelRow.className = "control__label";
  labelRow.textContent = control.label;
  wrapper.append(labelRow);

  switch (control.type) {
    case "slider": {
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(control.min);
      input.max = String(control.max);
      input.step = String(control.step ?? 1);
      input.value = String(params[control.id] ?? control.default);
      const value = document.createElement("output");
      value.className = "control__value";
      value.textContent = input.value;
      input.addEventListener("input", () => {
        params[control.id] = Number(input.value);
        value.textContent = input.value;
        onChange();
      });
      labelRow.append(value);
      wrapper.append(input);
      break;
    }
    case "select": {
      const select = document.createElement("select");
      for (const option of control.options) {
        const el = document.createElement("option");
        el.value = option.value;
        el.textContent = option.label;
        select.append(el);
      }
      select.value = String(params[control.id] ?? control.default);
      select.addEventListener("change", () => {
        params[control.id] = select.value;
        onChange();
      });
      wrapper.append(select);
      break;
    }
    case "color": {
      const input = document.createElement("input");
      input.type = "color";
      input.value = String(params[control.id] ?? control.default);
      input.addEventListener("input", () => {
        params[control.id] = input.value;
        onChange();
      });
      wrapper.append(input);
      break;
    }
    case "checkbox": {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = Boolean(params[control.id] ?? control.default);
      wrapper.classList.add("control--checkbox");
      input.addEventListener("change", () => {
        params[control.id] = input.checked;
        onChange();
      });
      wrapper.append(input);
      break;
    }
  }

  return wrapper;
}

/** A text control rendered as a collapsed <details> the user clicks to expand. */
function buildTextControl(
  control: Extract<FilterControl, { type: "text" }>,
  params: ParamValues,
  onChange: () => void,
): HTMLElement {
  const details = document.createElement("details");
  details.className = "control control--text";

  const summary = document.createElement("summary");
  summary.className = "control__summary";
  summary.textContent = control.label;
  details.append(summary);

  const input = document.createElement("textarea");
  input.className = "control__textarea";
  input.rows = 4;
  input.placeholder = control.placeholder ?? "";
  input.value = String(params[control.id] ?? control.default);
  input.addEventListener("input", () => {
    params[control.id] = input.value;
    onChange();
  });
  details.append(input);

  return details;
}
