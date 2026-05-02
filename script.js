let state = "IDLE";
let file = null;
let imageReady = false;

const dropZone = document.getElementById("dropZone");
const preview = document.getElementById("preview");
const analyzeButton = document.getElementById("analyzeButton");
const buttonText = document.getElementById("buttonText");
const spinner = document.getElementById("spinner");
const status = document.getElementById("status");
const historyEl = document.getElementById("history");

analyzeButton.onclick = analyze;

dropZone.onclick = () => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = e => loadFile(e.target.files[0]);
  input.click();
};

dropZone.ondragover = e => {
  e.preventDefault();
  dropZone.classList.add("border-blue-400", "bg-slate-50");
};

dropZone.ondragleave = () => dropZone.classList.remove("border-blue-400", "bg-slate-50");

dropZone.ondrop = e => {
  e.preventDefault();
  dropZone.classList.remove("border-blue-400", "bg-slate-50");
  loadFile(e.dataTransfer.files[0]);
};

function loadFile(f) {
  if (!f || !f.type.startsWith("image/")) {
    return alert("من فضلك اختر صورة صحيحة من نوع JPG أو PNG أو WEBP.");
  }

  file = f;
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const maxSize = 512;
      let { width, height } = img;

      if (width > height) {
        if (width > maxSize) {
          height = (height * maxSize) / width;
          width = maxSize;
        }
      } else {
        if (height > maxSize) {
          width = (width * maxSize) / height;
          height = maxSize;
        }
      }

      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(blob => {
        file = new File([blob], f.name, { type: f.type });
        preview.src = URL.createObjectURL(file);
        preview.classList.remove("hidden");
        imageReady = true;
        setAnalyzeButton();
        setState("IDLE");
        dropZone.innerHTML = `
          <p class="font-semibold text-slate-700">${f.name}</p>
          <p class="text-sm text-slate-500 mt-2">الصورة جاهزة للتحليل</p>
        `;
      }, f.type, 0.8);
    };
    img.src = e.target.result;
  };

  reader.readAsDataURL(f);
}

async function analyze() {
  if (!file || !imageReady) {
    return alert("من فضلك اختر صورة أولاً ثم اضغط تحليل.");
  }

  document.getElementById("results").classList.add("hidden");
  setState("SCANNING");
  setLoading(true);

  const form = new FormData();
  form.append("image", file);
  const apiUrl = window.location.protocol === "file:" ? "http://localhost:3000/analyze" : "/analyze";

  try {
    const res = await fetch(apiUrl, {
      method: "POST",
      body: form
    });

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error || `خطأ في الخادم ${res.status}`);
    }

    const data = await res.json();

    if (data.error) {
      throw new Error(data.error);
    }

    render(data);
    saveHistory(data);
    setState("SUCCESS");
  } catch (e) {
    alert(`حدث خطأ: ${e.message}`);
    setState("ERROR");
  } finally {
    setLoading(false);
  }
}

function setLoading(loading) {
  analyzeButton.disabled = loading || !imageReady;
  spinner.classList.toggle('hidden', !loading);
  buttonText.textContent = loading ? 'جاري التحليل...' : 'تحليل الصورة';
}

function setState(s) {
  state = s;
  const messages = {
    "IDLE": "اختر صورة للبدء.",
    "SCANNING": "جاري التحليل...",
    "SUCCESS": "تم التحليل بنجاح.",
    "ERROR": "حدث خطأ، حاول مرة أخرى.",
  };
  status.innerText = messages[s] || s;
}

function setAnalyzeButton() {
  analyzeButton.disabled = !imageReady;
  analyzeButton.classList.toggle('bg-blue-500', imageReady);
  analyzeButton.classList.toggle('bg-gray-400', !imageReady);
}

function render(data) {
  const results = document.getElementById("results");
  results.classList.remove("hidden");

  document.getElementById("desc").innerText = "📝 " + (data.description || "- ");
  document.getElementById("mood").innerText = "😊 " + (data.mood || "- ");
  document.getElementById("scene").innerText = "🏞️ " + (data.scene || "- ");
  document.getElementById("emotions").innerText = "💭 " + (data.emotions || "- ");
  document.getElementById("objects").innerText = "🔍 " + ((data.objects && data.objects.length) ? data.objects.join(", ") : "- ");

  const colors = document.getElementById("colors");
  colors.innerHTML = "";
  (data.colors || []).forEach(c => {
    const div = document.createElement("div");
    div.style.background = c;
    div.className = "w-6 h-6 rounded";
    colors.appendChild(div);
  });
}

function saveHistory(data) {
  const history = JSON.parse(localStorage.getItem("history")) || [];
  history.push({ description: data.description || 'تحليل جديد', date: new Date().toLocaleString('ar-EG') });
  localStorage.setItem("history", JSON.stringify(history));
  showHistory();
}

function showHistory() {
  const history = JSON.parse(localStorage.getItem("history")) || [];
  historyEl.innerHTML = history.slice(-3).reverse().map(item => `
    <div class="rounded-xl p-3 bg-slate-100">
      <p class="font-medium text-slate-700">${item.description}</p>
      <p class="text-xs text-slate-500 mt-1">${item.date}</p>
    </div>
  `).join("");
}

showHistory();
setAnalyzeButton();
