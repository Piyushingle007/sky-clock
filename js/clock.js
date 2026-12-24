/**
 * Live rolling-digit clock engine with timezone sync, 12/24h, optional seconds,
 * full date, and time-of-day greeting.
 */

export class RollingClock {
  constructor({ clockEl, periodEl, dateEl, greetingEl, tzNoteEl }) {
    this.clockEl = clockEl;
    this.periodEl = periodEl;
    this.dateEl = dateEl;
    this.greetingEl = greetingEl;
    this.tzNoteEl = tzNoteEl;

    this.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    this.hourFormat = "12";
    this.showSeconds = true;
    this.animate = true;

    this.slots = [];
    this.prevDigits = "";
    this.timerId = null;
    this.paused = false;
    this.currentHour24 = new Date().getHours();
    this.onMinuteTick = null;
    this.lastMinuteKey = "";

    this.buildStructure();
  }

  setConfig({ timezone, hourFormat, showSeconds, animate, cityName }) {
    let rebuild = false;
    if (timezone && timezone !== this.timezone) {
      this.timezone = timezone;
      this.prevDigits = "";
    }
    if (hourFormat && hourFormat !== this.hourFormat) {
      this.hourFormat = hourFormat;
      rebuild = true;
    }
    if (typeof showSeconds === "boolean" && showSeconds !== this.showSeconds) {
      this.showSeconds = showSeconds;
      rebuild = true;
    }
    if (typeof animate === "boolean") {
      this.animate = animate;
    }
    this.cityName = cityName || "";

    if (rebuild) {
      this.buildStructure();
    }
    this.update(true);
  }

  buildStructure() {
    this.clockEl.innerHTML = "";
    this.clockEl.classList.toggle("has-seconds", this.showSeconds);
    this.slots = [];
    this.prevDigits = "";

    const pattern = this.showSeconds ? "HH:MM:SS" : "HH:MM";
    for (const ch of pattern) {
      if (ch === ":") {
        const colon = document.createElement("span");
        colon.className = "clock-colon";
        colon.textContent = ":";
        colon.setAttribute("aria-hidden", "true");
        this.clockEl.appendChild(colon);
      } else {
        const slot = document.createElement("span");
        slot.className = "digit-slot";
        slot.setAttribute("aria-hidden", "true");

        const track = document.createElement("span");
        track.className = "digit-track";

        const top = document.createElement("span");
        top.className = "digit-char";
        top.textContent = "0";

        const bottom = document.createElement("span");
        bottom.className = "digit-char";
        bottom.textContent = "0";

        track.appendChild(top);
        track.appendChild(bottom);
        slot.appendChild(track);
        this.clockEl.appendChild(slot);

        this.slots.push({ slot, track, top, bottom, timer: null });
      }
    }
  }

  getNowParts() {
    const now = new Date();
    let tz = this.timezone;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
    } catch {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    }

    const parts24 = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const getPart = (parts, type) => parts.find((p) => p.type === type)?.value ?? "00";
    let h24 = parseInt(getPart(parts24, "hour"), 10);
    if (h24 === 24) h24 = 0;
    const min = getPart(parts24, "minute");
    const sec = getPart(parts24, "second");

    const fullDate = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(now);

    let hourDisplay = String(h24).padStart(2, "0");
    let period = "";
    if (this.hourFormat === "12") {
      period = h24 >= 12 ? "PM" : "AM";
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      hourDisplay = String(h12).padStart(2, "0");
    }

    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const isDifferentTz = tz !== localTz;

    return {
      now,
      h24,
      minutes: parseInt(min, 10),
      seconds: parseInt(sec, 10),
      hourDisplay,
      min,
      sec,
      period,
      fullDate,
      tz,
      isDifferentTz,
    };
  }

  getGreeting(h24) {
    if (h24 >= 5 && h24 < 12) return "Good morning";
    if (h24 >= 12 && h24 < 17) return "Good afternoon";
    if (h24 >= 17 && h24 < 21) return "Good evening";
    return "Good night";
  }

  setDigit(slotObj, nextChar, immediate) {
    if (immediate || !this.animate) {
      if (slotObj.timer) clearTimeout(slotObj.timer);
      slotObj.track.classList.remove("is-rolling");
      slotObj.top.textContent = nextChar;
      slotObj.bottom.textContent = nextChar;
      return;
    }

    if (slotObj.timer) {
      clearTimeout(slotObj.timer);
      slotObj.track.classList.remove("is-rolling");
      slotObj.top.textContent = slotObj.bottom.textContent;
    }

    const currentChar = slotObj.top.textContent;
    if (currentChar === nextChar) return;

    slotObj.bottom.textContent = nextChar;
    // Force reflow so transition always triggers cleanly on consecutive ticks
    void slotObj.track.offsetHeight;
    slotObj.track.classList.add("is-rolling");

    slotObj.timer = setTimeout(() => {
      slotObj.track.classList.remove("is-rolling");
      slotObj.top.textContent = nextChar;
      slotObj.timer = null;
    }, 430);
  }

  update(immediate = false) {
    const parts = this.getNowParts();
    this.currentHour24 = parts.h24;

    const digits = this.showSeconds
      ? `${parts.hourDisplay}${parts.min}${parts.sec}`
      : `${parts.hourDisplay}${parts.min}`;

    for (let i = 0; i < this.slots.length; i++) {
      const ch = digits[i] || "0";
      if (immediate || ch !== this.prevDigits[i]) {
        this.setDigit(this.slots[i], ch, immediate);
      }
    }
    this.prevDigits = digits;

    // Accessible screen-reader label
    const wrapper = this.clockEl.parentElement;
    if (wrapper) {
      const readable = this.showSeconds
        ? `${parts.hourDisplay}:${parts.min}:${parts.sec}${parts.period ? " " + parts.period : ""}`
        : `${parts.hourDisplay}:${parts.min}${parts.period ? " " + parts.period : ""}`;
      wrapper.setAttribute("aria-label", `Current time: ${readable}`);
    }

    if (this.hourFormat === "12") {
      this.periodEl.hidden = false;
      this.periodEl.textContent = parts.period;
    } else {
      this.periodEl.hidden = true;
    }

    this.dateEl.textContent = parts.fullDate;
    this.greetingEl.textContent = this.getGreeting(parts.h24);

    if (this.tzNoteEl) {
      if (parts.isDifferentTz && this.cityName) {
        this.tzNoteEl.hidden = false;
        this.tzNoteEl.textContent = `Local time in ${this.cityName} (${parts.tz.replaceAll("_", " ")})`;
      } else {
        this.tzNoteEl.hidden = true;
      }
    }

    const minuteKey = `${parts.fullDate}-${parts.h24}:${parts.min}`;
    if (minuteKey !== this.lastMinuteKey) {
      this.lastMinuteKey = minuteKey;
      if (typeof this.onMinuteTick === "function") {
        this.onMinuteTick(parts);
      }
    }
  }

  start() {
    this.stop();
    this.paused = false;
    this.update(true);

    const scheduleNext = () => {
      if (this.paused) return;
      const ms = 1000 - (Date.now() % 1000) + 12;
      this.timerId = setTimeout(() => {
        this.update(false);
        scheduleNext();
      }, ms);
    };
    scheduleNext();
  }

  stop() {
    this.paused = true;
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  pause() {
    this.stop();
  }

  resume() {
    if (!this.paused) return;
    this.start();
  }
}
