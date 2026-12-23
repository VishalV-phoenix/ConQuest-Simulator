export class TimelineUI {
  constructor({ listEl, mobileSelectEl, stages, onSelectStage }) {
    this.listEl = listEl;
    this.mobileSelectEl = mobileSelectEl;
    this.stages = stages;
    this.onSelectStage = onSelectStage;

    this.mobileSelectEl.addEventListener("change", () => {
      const id = Number(this.mobileSelectEl.value);
      if (id) this.onSelectStage(id);
    });
  }

  render({ currentStage, completed, reviewing }) {
    const activeId = reviewing ?? currentStage;
    this.listEl.innerHTML = "";
    this.mobileSelectEl.innerHTML = "";

    for (const stage of this.stages) {
      const isCompleted = completed.includes(stage.id);
      const isCurrent = stage.id === currentStage;
      const isSelected = stage.id === activeId;
      const isAccessible = stage.implemented && (isCompleted || isCurrent);

      // Desktop list item
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "timeline-item-btn";
      if (isSelected) btn.classList.add("is-active");
      else if (isCompleted) btn.classList.add("is-completed");
      else if (!isAccessible) btn.classList.add("is-locked");

      btn.disabled = !isAccessible;
      if (isSelected) btn.setAttribute("aria-current", "step");

      const num = document.createElement("span");
      num.className = "timeline-num";
      num.textContent = isCompleted && !isSelected ? "✓" : String(stage.id);

      const label = document.createElement("span");
      label.className = "timeline-label";
      label.textContent = stage.title;

      btn.appendChild(num);
      btn.appendChild(label);

      if (isAccessible) {
        btn.addEventListener("click", () => this.onSelectStage(stage.id));
      }

      li.appendChild(btn);
      this.listEl.appendChild(li);

      // Mobile select option
      const opt = document.createElement("option");
      opt.value = String(stage.id);
      const statusSuffix = isCompleted ? " (Done)" : isCurrent ? " (Current)" : " (Locked)";
      opt.textContent = `${stage.id}. ${stage.title}${statusSuffix}`;
      opt.disabled = !isAccessible;
      opt.selected = isSelected;
      this.mobileSelectEl.appendChild(opt);
    }
  }
}
