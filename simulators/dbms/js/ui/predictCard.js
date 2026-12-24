import { renderRichText } from "/shared/js/ui/infoDrawer.js?v=3";

export function renderPredictCard({ container, promptText, options, concepts, onCorrect }) {
  container.innerHTML = "";

  const wrap = document.createElement("div");
  wrap.className = "predict-block";

  const prompt = document.createElement("p");
  prompt.className = "predict-prompt";
  prompt.appendChild(renderRichText(promptText, concepts, { buttonChip: true }));
  wrap.appendChild(prompt);

  const list = document.createElement("div");
  list.className = "options-list";

  const feedbackEl = document.createElement("div");
  feedbackEl.className = "feedback-box hidden";

  let answered = false;

  options.forEach((opt, idx) => {
    const btn = document.createElement("div");
    btn.className = "option-btn";
    btn.setAttribute("role", "button");
    btn.tabIndex = 0;

    const letter = document.createElement("span");
    letter.className = "option-letter";
    letter.textContent = String.fromCharCode(65 + idx);

    const txt = document.createElement("span");
    txt.appendChild(renderRichText(opt.text, concepts, { buttonChip: true }));

    btn.appendChild(letter);
    btn.appendChild(txt);

    btn.addEventListener("keydown", (e) => {
      if (e.target.closest(".term-chip, .term-info-btn")) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        btn.click();
      }
    });

    btn.addEventListener("click", (e) => {
      if (e.target.closest(".term-chip, .term-info-btn")) return;
      if (answered && opt.correct) return;

      for (const b of list.querySelectorAll(".option-btn")) {
        b.classList.remove("is-wrong");
      }

      if (opt.correct) {
        answered = true;
        btn.classList.add("is-correct");
        feedbackEl.className = "feedback-box is-correct";
        for (const b of list.querySelectorAll(".option-btn")) {
          b.setAttribute("aria-disabled", "true");
        }
        onCorrect?.();
      } else {
        btn.classList.add("is-wrong");
        feedbackEl.className = "feedback-box is-wrong";
      }

      feedbackEl.innerHTML = "";
      const title = document.createElement("div");
      title.className = "feedback-title";
      title.textContent = opt.correct ? "Right" : "Not quite — try again";
      const body = document.createElement("div");
      body.appendChild(renderRichText(opt.feedback, concepts, { buttonChip: true }));
      feedbackEl.appendChild(title);
      feedbackEl.appendChild(body);
      feedbackEl.classList.remove("hidden");
    });

    list.appendChild(btn);
  });

  wrap.appendChild(list);
  wrap.appendChild(feedbackEl);
  container.appendChild(wrap);
}
