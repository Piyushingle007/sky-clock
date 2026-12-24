import { CARD_META, escapeHtml } from "./config.js";

export class SettingsDrawer {
  constructor({ onChange, onReset }) {
    this.onChange = onChange;
    this.onReset = onReset;

    this.drawer = document.getElementById("settings-drawer");
    this.scrim = document.getElementById("settings-scrim");
    this.openBtn = document.getElementById("btn-open-settings");
    this.closeBtn = document.getElementById("btn-close-settings");
    this.resetBtn = document.getElementById("btn-reset-settings");
    this.secondsInput = document.getElementById("toggle-seconds");
    this.cardOrderList = document.getElementById("card-order-list");
    this.reducedHint = document.getElementById("reduced-motion-hint");

    this.themeBtns = Array.from(document.querySelectorAll("[data-theme-value]"));
    this.accentBtns = Array.from(document.querySelectorAll("[data-accent-value]"));
    this.hourBtns = Array.from(document.querySelectorAll("[data-hour-value]"));
    this.unitBtns = Array.from(document.querySelectorAll("[data-unit-value]"));
    this.animBtns = Array.from(document.querySelectorAll("[data-anim-value]"));

    this.settings = null;
    this.dragSourceId = null;
    this.lastFocused = null;

    this.bindEvents();
  }

  bindEvents() {
    this.openBtn.addEventListener("click", () => this.open());
    this.closeBtn.addEventListener("click", () => this.close());
    this.scrim.addEventListener("click", () => this.close());

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !this.drawer.hidden) {
        this.close();
      }
    });

    this.bindRadioGroup(this.themeBtns, "themeValue", (val) => this.update({ theme: val }));
    this.bindRadioGroup(this.accentBtns, "accentValue", (val) => this.update({ accent: val }));
    this.bindRadioGroup(this.hourBtns, "hourValue", (val) => this.update({ hourFormat: val }));
    this.bindRadioGroup(this.unitBtns, "unitValue", (val) => this.update({ unit: val }));
    this.bindRadioGroup(this.animBtns, "animValue", (val) => this.update({ animIntensity: val }));

    this.secondsInput.addEventListener("change", () => {
      this.update({ showSeconds: this.secondsInput.checked });
    });

    this.resetBtn.addEventListener("click", () => {
      if (typeof this.onReset === "function") {
        this.onReset();
      }
    });
  }

  bindRadioGroup(buttons, dataKey, onSelect) {
    buttons.forEach((btn, idx) => {
      btn.addEventListener("click", () => onSelect(btn.dataset[dataKey]));
      btn.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          const next = buttons[(idx + 1) % buttons.length];
          next.focus();
          onSelect(next.dataset[dataKey]);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          const prev = buttons[(idx - 1 + buttons.length) % buttons.length];
          prev.focus();
          onSelect(prev.dataset[dataKey]);
        }
      });
    });
  }

  update(patch) {
    this.settings = { ...this.settings, ...patch };
    this.syncControls();
    if (typeof this.onChange === "function") {
      this.onChange(this.settings, patch);
    }
  }

  setSettings(settings, { reducedMotion = false } = {}) {
    this.settings = settings;
    if (this.reducedHint) {
      this.reducedHint.hidden = !reducedMotion;
    }
    this.syncControls();
  }

  syncControls() {
    if (!this.settings) return;
    const s = this.settings;

    this.themeBtns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.themeValue === s.theme)));
    this.accentBtns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.accentValue === s.accent)));
    this.hourBtns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.hourValue === s.hourFormat)));
    this.unitBtns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.unitValue === s.unit)));
    this.animBtns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.animValue === s.animIntensity)));
    this.secondsInput.checked = Boolean(s.showSeconds);

    this.renderCardOrderList();
  }

  renderCardOrderList() {
    const order = this.settings.cardOrder;
    const vis = this.settings.cardVisibility;

    this.cardOrderList.innerHTML = order
      .map((id, idx) => {
        const meta = CARD_META[id];
        if (!meta) return "";
        return `
          <li class="card-order-item" draggable="true" data-card-id="${id}">
            <span class="material-symbols-rounded drag-handle" aria-hidden="true">drag_indicator</span>
            <label class="card-order-label">
              <input type="checkbox" data-toggle-card="${id}" ${vis[id] ? "checked" : ""}>
              <span>${escapeHtml(meta.label)}</span>
            </label>
            <div class="order-btns">
              <button type="button" class="icon-btn icon-btn-sm ripple-surface" data-move="up" data-card-id="${id}" aria-label="Move ${escapeHtml(meta.label)} up" ${idx === 0 ? "disabled" : ""}>
                <span class="material-symbols-rounded">arrow_upward</span>
              </button>
              <button type="button" class="icon-btn icon-btn-sm ripple-surface" data-move="down" data-card-id="${id}" aria-label="Move ${escapeHtml(meta.label)} down" ${idx === order.length - 1 ? "disabled" : ""}>
                <span class="material-symbols-rounded">arrow_downward</span>
              </button>
            </div>
          </li>
        `;
      })
      .join("");

    // Bind toggles
    this.cardOrderList.querySelectorAll("[data-toggle-card]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.dataset.toggleCard;
        this.update({
          cardVisibility: {
            ...this.settings.cardVisibility,
            [id]: cb.checked,
          },
        });
      });
    });

    // Bind up/down buttons for keyboard/touch accessibility
    this.cardOrderList.querySelectorAll("[data-move]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.cardId;
        const dir = btn.dataset.move === "up" ? -1 : 1;
        this.moveCard(id, dir);
      });
    });

    // Bind drag & drop reorder
    this.cardOrderList.querySelectorAll(".card-order-item").forEach((item) => {
      const id = item.dataset.cardId;
      item.addEventListener("dragstart", (e) => {
        this.dragSourceId = id;
        item.classList.add("is-dragging");
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", id); } catch {}
      });
      item.addEventListener("dragend", () => {
        this.dragSourceId = null;
        item.classList.remove("is-dragging");
        this.cardOrderList.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
      });
      item.addEventListener("dragover", (e) => {
        e.preventDefault();
        if (this.dragSourceId && this.dragSourceId !== id) {
          item.classList.add("drag-over");
        }
      });
      item.addEventListener("dragleave", () => {
        item.classList.remove("drag-over");
      });
      item.addEventListener("drop", (e) => {
        e.preventDefault();
        item.classList.remove("drag-over");
        const src = this.dragSourceId || e.dataTransfer?.getData("text/plain");
        if (!src || src === id) return;
        const next = [...this.settings.cardOrder];
        const fromIdx = next.indexOf(src);
        const toIdx = next.indexOf(id);
        if (fromIdx < 0 || toIdx < 0) return;
        next.splice(fromIdx, 1);
        next.splice(toIdx, 0, src);
        this.update({ cardOrder: next });
      });
    });
  }

  moveCard(id, delta) {
    const next = [...this.settings.cardOrder];
    const idx = next.indexOf(id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    this.update({ cardOrder: next });
    // Restore focus to moved button
    const selector = `[data-card-id="${id}"][data-move="${delta < 0 ? "up" : "down"}"]`;
    const btn = this.cardOrderList.querySelector(selector);
    if (btn && !btn.disabled) btn.focus();
  }

  open() {
    this.lastFocused = document.activeElement;
    this.scrim.hidden = false;
    this.drawer.hidden = false;
    this.openBtn.setAttribute("aria-expanded", "true");
    this.closeBtn.focus();
  }

  close() {
    this.scrim.hidden = true;
    this.drawer.hidden = true;
    this.openBtn.setAttribute("aria-expanded", "false");
    if (this.lastFocused && typeof this.lastFocused.focus === "function") {
      this.lastFocused.focus();
    }
  }
}
