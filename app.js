
// ========================================
// 1. إعداد Supabase
// ========================================

const SUPABASE_URL = "https://lxanuhrhymnqcfobhhxb.supabase.co";

// الصق هنا المفتاح العام sb_publishable الموجود عندك
const SUPABASE_KEY = "sb_publishable_YLkL5r7cSPCWHy20B-UXcw_yh9hceSZ";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

// ========================================
// 2. العناصر الأساسية
// ========================================

const $ = (id) => document.getElementById(id);

let currentUser = null;
let currentAds = [];
let authMode = "login";
let showingMyAds = false;

let favorites = JSON.parse(
  localStorage.getItem("bey3ha_favorites") || "[]"
);

// ========================================
// 3. أدوات مساعدة
// ========================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function openModal(id) {
  $(id)?.classList.add("show");
}

function closeModal(id) {
  $(id)?.classList.remove("show");
}

function showMessage(id, message, isError = false) {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.style.color = isError ? "#e65d5d" : "var(--primary)";
}

function formatPrice(price) {
  return Number(price || 0).toLocaleString("ar-EG") + " ج.م";
}

// ========================================
// 4. تسجيل الدخول وإنشاء الحساب
// ========================================

function setAuthMode(mode) {
  authMode = mode;

  const isSignup = mode === "signup";

  $("authTitle").textContent = isSignup
    ? "إنشاء حساب جديد"
    : "تسجيل الدخول";

  $("authNote").textContent = isSignup
    ? "انضم إلى مجتمع Bey3ha"
    : "أهلاً بك مرة أخرى";

  $("nameField").hidden = !isSignup;
  $("authName").required = isSignup;

  $("authSubmit").textContent = isSignup
    ? "إنشاء الحساب"
    : "دخول";

  $("authSwitchLabel").textContent = isSignup
    ? "لديك حساب بالفعل؟"
    : "ليس لديك حساب؟";

  $("authSwitch").textContent = isSignup
    ? "تسجيل الدخول"
    : "إنشاء حساب";

  showMessage("authMessage", "");
}

$("loginBtn")?.addEventListener("click", () => {
  if (currentUser) {
    openProfile();
  } else {
    setAuthMode("login");
    openModal("loginModal");
  }
});

$("authSwitch")?.addEventListener("click", () => {
  setAuthMode(authMode === "login" ? "signup" : "login");
});

$("authForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const name = $("authName").value.trim();

  $("authSubmit").disabled = true;
  showMessage("authMessage", "جاري التنفيذ...");

  try {
    if (authMode === "signup") {
      if (!name) {
        throw new Error("اكتب اسمك أولاً");
      }

      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name
          }
        }
      });

      if (error) throw error;

      if (data.user) {
        await supabaseClient.from("profiles").upsert({
          id: data.user.id,
          full_name: name
        });

        // نحفظ الإيميل في جدول مقفول على الأدمن بس (profile_emails).
        // لو الجدول لسه مش موجود أو الـ insert فشل، التسجيل بيكمل عادي.
        try {
          await supabaseClient.from("profile_emails").insert({
            user_id: data.user.id,
            email: email
          });
        } catch (e) {
          /* تجاهل بهدوء */
        }

        showMessage(
          "authMessage",
          "تم إنشاء الحساب. لو طُلب منك تأكيد البريد، افتح رسالة التأكيد."
        );
      }
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      showMessage("authMessage", "تم تسجيل الدخول بنجاح");

      closeModal("loginModal");
      await refreshUser();
    }
  } catch (error) {
    showMessage("authMessage", error.message, true);
  } finally {
    $("authSubmit").disabled = false;
  }
});


// ========================================
// 4.b رقم التواصل
// ========================================

const COUNTRY_CODES = {
  "مصر": "20", "السعودية": "966", "الإمارات": "971", "الكويت": "965",
  "قطر": "974", "الأردن": "962", "المغرب": "212", "الجزائر": "213",
  "تونس": "216", "العراق": "964", "لبنان": "961", "فلسطين": "970",
  "ليبيا": "218", "السودان": "249", "عُمان": "968", "البحرين": "973",
  "اليمن": "967"
};

function waNumber(phone, country) {
  let digits = String(phone || "").replace(/[^\d]/g, "");
  if (!digits) return "";

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = (COUNTRY_CODES[country] || "20") + digits.slice(1);
  }

  return digits;
}

$("joinBtn")?.addEventListener("click", () => {
  setAuthMode("signup");
  openModal("loginModal");
});

// ========================================
// 5. متابعة حالة الحساب
// ========================================

async function refreshUser() {
  const { data, error } = await supabaseClient.auth.getUser();

  if (error) {
    console.error(error);
    return;
  }

  currentUser = data.user || null;
  updateLoginButton();
}

function updateLoginButton() {
  const button = $("loginBtn");
  if (!button) return;

  const joinSection = $("joinSection");
  if (joinSection) {
    joinSection.style.display = currentUser ? "none" : "";
  }

  if (!currentUser) {
    button.innerHTML = "دخول";
    button.classList.remove("logged-in");
    return;
  }

  const initial = (currentUser.user_metadata?.full_name || currentUser.email || "؟")
    .trim()
    .charAt(0)
    .toUpperCase();

  button.innerHTML = `<span class="nav-avatar">${escapeHTML(initial)}</span><span>حسابي</span>`;
  button.classList.add("logged-in");
}

supabaseClient.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  updateLoginButton();
});

// ========================================
// 6. تحميل الإعلانات
// ========================================

async function loadAds() {
  const grid = $("adsGrid");

  if (!grid) return;

  grid.innerHTML = '<p class="empty-state">جاري تحميل الإعلانات...</p>';

  try {
    const { data, error } = await supabaseClient
      .from("ads")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    currentAds = data || [];
    renderAds(currentAds);
  } catch (error) {
    console.error("Ads error:", error);

    grid.innerHTML = `
      <p class="empty-state">
        لم نتمكن من تحميل الإعلانات.
        تأكد من وجود جدول ads وسياسات الوصول في Supabase.
      </p>
    `;
  }
}

// ========================================
// 7. عرض الإعلانات
// ========================================

function renderAds(ads) {
  const grid = $("adsGrid");
  if (!grid) return;

  if (!ads.length) {
    grid.innerHTML = '<p class="empty-state">لا توجد إعلانات حاليًا.</p>';
    return;
  }

  grid.innerHTML = ads.map((ad) => {
    const isFavorite = favorites.includes(ad.id);

    return `
      <article class="ad-card">
        <div class="ad-image">
          ${
            (ad.images && ad.images.length)
            ? `<img src="${escapeHTML(ad.images[0])}" alt="${escapeHTML(ad.title)}" loading="lazy">`
            : `<span class="emoji">📦</span>`
          }

          <button
            class="favorite-btn"
            data-action="favorite"
            data-id="${escapeHTML(ad.id)}"
            title="المفضلة"
          >${isFavorite ? "♥" : "♡"}</button>
        </div>

        <div class="ad-info">
          <h3>${escapeHTML(ad.title)}</h3>

          <div class="ad-price">
            ${formatPrice(ad.price)}
          </div>

          <div class="ad-meta">
            ${escapeHTML(ad.city || "")}
            ${ad.city && ad.country ? " - " : ""}
            ${escapeHTML(ad.country || "")}
          </div>

          <div class="ad-meta">
            ${escapeHTML(ad.category || "")}
          </div>

          <div class="ad-actions">
            <button
              data-action="details"
              data-id="${escapeHTML(ad.id)}"
            >التفاصيل</button>

            ${
              currentUser && currentUser.id === ad.user_id
              ? `
                <button data-action="edit" data-id="${escapeHTML(ad.id)}">
                  تعديل
                </button>
                <button data-action="delete" data-id="${escapeHTML(ad.id)}">
                  حذف
                </button>
              `
              : ""
            }
          </div>
        </div>
      </article>
    `;
  }).join("");
}

// ========================================
// 8. نشر إعلان جديد
// ========================================

function openAddAd() {
  if (!currentUser) {
    setAuthMode("login");
    openModal("loginModal");
    showMessage("authMessage", "سجل الدخول أولاً لإضافة إعلان.");
    return;
  }

  $("adForm").reset();
  showMessage("adMessage", "");
  openModal("adModal");
}

$("addAdBtn")?.addEventListener("click", openAddAd);
$("heroAddBtn")?.addEventListener("click", openAddAd);

$("adForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) {
    showMessage("adMessage", "سجل الدخول أولاً.", true);
    return;
  }

  const ad = {
    user_id: currentUser.id,
    title: $("adTitle").value.trim(),
    description: $("adDescription").value.trim(),
    price: Number($("adPrice").value),
    category: $("adCategory").value,
    country: $("adCountry").value,
    city: $("adCity").value.trim(),
    phone: $("adPhone").value.trim(),
    condition: $("adCondition").value
  };

  const button = $("adForm").querySelector('button[type="submit"]');
  button.disabled = true;

  try {
    const files = [...($("adImages")?.files || [])].slice(0, 4);

    if (files.length) {
      showMessage("adMessage", "جاري رفع الصور...");
      ad.images = await uploadAdImages(files);
    }

    showMessage("adMessage", "جاري نشر الإعلان...");

    const { error } = await supabaseClient
      .from("ads")
      .insert(ad);

    if (error) throw error;

    showMessage("adMessage", "تم نشر الإعلان بنجاح!");

    $("adForm").reset();
    if ($("adImagesPreview")) $("adImagesPreview").innerHTML = "";

    await loadAds();

    setTimeout(() => closeModal("adModal"), 1000);
  } catch (error) {
    showMessage("adMessage", error.message, true);
  } finally {
    button.disabled = false;
  }
});

// ========================================
// 8.b رفع صور الإعلان
// ========================================

function compressImage(file, maxSize, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      let width = img.naturalWidth;
      let height = img.naturalHeight;

      if (width > maxSize || height > maxSize) {
        const ratio = Math.min(maxSize / width, maxSize / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);

      URL.revokeObjectURL(objectUrl);

      canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error("فشل تجهيز الصورة")),
        "image/jpeg",
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("الصورة مش مقروءة، جرب صورة تانية"));
    };

    img.src = objectUrl;
  });
}

async function uploadAdImages(files) {
  const urls = [];

  for (const file of files) {
    const blob = await compressImage(file, 1200, 0.82);
    const path = `${currentUser.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;

    const { error } = await supabaseClient
      .storage
      .from("ad-images")
      .upload(path, blob, { contentType: "image/jpeg", upsert: false });

    if (error) throw error;

    const { data } = supabaseClient
      .storage
      .from("ad-images")
      .getPublicUrl(path);

    urls.push(data.publicUrl);
  }

  return urls;
}

$("adImages")?.addEventListener("change", (event) => {
  const box = $("adImagesPreview");
  if (!box) return;

  box.innerHTML = "";

  [...event.target.files].slice(0, 4).forEach((file) => {
    const img = document.createElement("img");
    img.src = URL.createObjectURL(file);
    box.appendChild(img);
  });
});

// ========================================
// 9. المفضلة
// ========================================

function toggleFavorite(id) {
  if (favorites.includes(id)) {
    favorites = favorites.filter(item => item !== id);
  } else {
    favorites.push(id);
  }

  localStorage.setItem(
    "bey3ha_favorites",
    JSON.stringify(favorites)
  );

  if (showingMyAds) {
    renderAds(currentAds.filter(ad => ad.user_id === currentUser?.id));
  } else {
    renderAds(currentAds);
  }
}

$("favoritesBtn")?.addEventListener("click", () => {
  showingMyAds = false;

  const favoriteAds = currentAds.filter(ad =>
    favorites.includes(ad.id)
  );

  $("adsHeading").textContent = "إعلاناتي المفضلة";
  renderAds(favoriteAds);

  $("adsSection").scrollIntoView({ behavior: "smooth" });
});

// ========================================
// 10. تفاصيل الإعلان
// ========================================

function showAdDetails(id) {
  const ad = currentAds.find(item => String(item.id) === String(id));

  if (!ad) return;

  const gallery = (ad.images && ad.images.length)
    ? `<div class="ad-gallery">${ad.images.map(src => `<img src="${escapeHTML(src)}" alt="${escapeHTML(ad.title)}">`).join("")}</div>`
    : "";

  $("adDetailsContent").innerHTML = `
    <h2>${escapeHTML(ad.title)}</h2>

    ${gallery}

    <h3 class="ad-price">${formatPrice(ad.price)}</h3>

    <p>${escapeHTML(ad.description || "لا يوجد وصف.")}</p>

    <p>القسم: ${escapeHTML(ad.category || "")}</p>
    <p>الحالة: ${escapeHTML(ad.condition || "")}</p>
    <p>الدولة: ${escapeHTML(ad.country || "")}</p>
    <p>المدينة: ${escapeHTML(ad.city || "")}</p>

    ${(() => {
      const wa = waNumber(ad.phone, ad.country);
      if (!wa) return `<p class="contact-missing">البايع ماحطش رقم تواصل.</p>`;
      return `
        <div class="contact-box">
          <p class="contact-label">للتواصل مع البايع</p>
          <div class="contact-row">
            <a class="primary-btn" href="https://wa.me/${wa}" target="_blank" rel="noopener">واتساب</a>
            <a class="secondary-btn" href="tel:+${wa}">اتصال</a>
          </div>
        </div>`;
    })()}
  `;

  openModal("detailsModal");
}

// ========================================
// 11. تعديل وحذف الإعلان
// ========================================

async function editAd(id) {
  const ad = currentAds.find(item => String(item.id) === String(id));

  if (!ad || ad.user_id !== currentUser?.id) return;

  const newTitle = prompt("اكتب العنوان الجديد:", ad.title);
  if (newTitle === null) return;

  const newPrice = prompt("اكتب السعر الجديد:", ad.price);
  if (newPrice === null) return;

  if (!newTitle.trim() || Number(newPrice) < 0 || newPrice.trim() === "") {
    alert("راجع العنوان والسعر.");
    return;
  }

  try {
    const { error } = await supabaseClient
      .from("ads")
      .update({
        title: newTitle.trim(),
        price: Number(newPrice)
      })
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (error) throw error;

    alert("تم تعديل الإعلان.");
    await loadAds();
  } catch (error) {
    alert("حدث خطأ: " + error.message);
  }
}

async function deleteAd(id) {
  const ad = currentAds.find(item => String(item.id) === String(id));

  if (!ad || ad.user_id !== currentUser?.id) return;

  if (!confirm("هل أنت متأكد من حذف الإعلان؟")) return;

  try {
    const { error } = await supabaseClient
      .from("ads")
      .delete()
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (error) throw error;

    alert("تم حذف الإعلان.");
    await loadAds();
  } catch (error) {
    alert("حدث خطأ: " + error.message);
  }
}

// ========================================
// 12. أزرار الإعلانات
// ========================================

$("adsGrid")?.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "favorite") toggleFavorite(id);
  if (action === "details") showAdDetails(id);
  if (action === "edit") editAd(id);
  if (action === "delete") deleteAd(id);
});

// ========================================
// 13. البحث والفلاتر
// ========================================

function applyFilters() {
  const search = $("searchInput").value.trim().toLowerCase();
  const category = $("categoryFilter").value;
  const country = $("countryFilter").value;
  const min = Number($("minPrice").value) || 0;
  const max = Number($("maxPrice").value) || Infinity;
  const sort = $("sortFilter").value;

  let filtered = currentAds.filter(ad => {
    const matchesSearch =
      !search ||
      (ad.title || "").toLowerCase().includes(search) ||
      (ad.description || "").toLowerCase().includes(search);

    const matchesCategory = !category || ad.category === category;
    const matchesCountry = !country || ad.country === country;
    const matchesMin = Number(ad.price) >= min;
    const matchesMax = Number(ad.price) <= max;

    return matchesSearch &&
      matchesCategory &&
      matchesCountry &&
      matchesMin &&
      matchesMax;
  });

  if (sort === "cheapest") {
    filtered.sort((a, b) => Number(a.price) - Number(b.price));
  } else if (sort === "expensive") {
    filtered.sort((a, b) => Number(b.price) - Number(a.price));
  } else {
    filtered.sort((a, b) =>
      new Date(b.created_at) - new Date(a.created_at)
    );
  }

  showingMyAds = false;
  $("adsHeading").textContent = "نتائج البحث";
  renderAds(filtered);
}

$("applyFilters")?.addEventListener("click", applyFilters);
$("searchBtn")?.addEventListener("click", applyFilters);

$("searchInput")?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") applyFilters();
});

$("showAllAds")?.addEventListener("click", () => {
  showingMyAds = false;
  $("adsHeading").textContent = "أحدث الإعلانات";
  renderAds(currentAds);
});

// ========================================
// 14. اختيار القسم
// ========================================

$("categoriesGrid")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;

  $("categoryFilter").value = button.dataset.category;

  document.querySelectorAll(".category-card").forEach(card => {
    card.classList.remove("active");
  });

  button.classList.add("active");

  applyFilters();

  $("adsSection").scrollIntoView({ behavior: "smooth" });
});

// ========================================
// 15. الملف الشخصي
// ========================================

async function loadProfile() {
  if (!currentUser) return;

  try {
    const { data, error } = await supabaseClient
      .from("profiles")
      .select("*")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (error) throw error;

    $("profileName").value =
      data?.full_name || currentUser.user_metadata?.full_name || "";

    $("profileCountry").value = data?.country || "";
    $("profileCity").value = data?.city || "";
    $("profileBio").value = data?.bio || "";

  } catch (error) {
    showMessage("profileMessage", error.message, true);
  }
}

$("profileForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) return;

  const profile = {
    id: currentUser.id,
    full_name: $("profileName").value.trim(),
    country: $("profileCountry").value.trim(),
    city: $("profileCity").value.trim(),
    bio: $("profileBio").value.trim(),
    updated_at: new Date().toISOString()
  };

  try {
    const { error } = await supabaseClient
      .from("profiles")
      .upsert(profile);

    if (error) throw error;

    showMessage("profileMessage", "تم حفظ بياناتك بنجاح.");
  } catch (error) {
    showMessage("profileMessage", error.message, true);
  }
});

// ========================================
// 16. لوحة الحساب (إعلاناتي / المفضلة / مشترياتي / بياناتي)
// ========================================

function profileThumb(ad) {
  return (ad.images && ad.images.length)
    ? `<img src="${escapeHTML(ad.images[0])}" alt="">`
    : `<span class="emoji">📦</span>`;
}

function profileItem(ad, actions) {
  return `
    <div class="profile-item">
      <div class="profile-thumb">${profileThumb(ad)}</div>

      <div class="profile-item-info">
        <strong>${escapeHTML(ad.title)}</strong>
        <span class="profile-item-price">${formatPrice(ad.price)}</span>
        <span class="profile-item-meta">
          ${escapeHTML(ad.city || "")}${ad.city && ad.country ? " - " : ""}${escapeHTML(ad.country || "")}
        </span>
      </div>

      <div class="profile-item-actions">
        ${actions || ""}
      </div>
    </div>
  `;
}

function renderProfileLists() {
  const myAds = currentAds.filter(ad => ad.user_id === currentUser?.id);
  const favAds = currentAds.filter(ad => favorites.includes(ad.id));

  const adsBox = $("profileAdsList");
  if (adsBox) {
    adsBox.innerHTML = myAds.length
      ? myAds.map(ad => profileItem(ad, `
          <button class="mini-btn" data-paction="details" data-id="${escapeHTML(ad.id)}">التفاصيل</button>
          <button class="mini-btn" data-paction="edit" data-id="${escapeHTML(ad.id)}">تعديل</button>
          <button class="mini-btn danger" data-paction="delete" data-id="${escapeHTML(ad.id)}">حذف</button>
        `)).join("")
      : '<p class="empty-state">لسه مضفتش أي إعلان.</p>';
  }

  const favBox = $("profileFavList");
  if (favBox) {
    favBox.innerHTML = favAds.length
      ? favAds.map(ad => profileItem(ad, `
          <button class="mini-btn" data-paction="details" data-id="${escapeHTML(ad.id)}">التفاصيل</button>
          <button class="mini-btn danger" data-paction="unfavorite" data-id="${escapeHTML(ad.id)}">إزالة</button>
        `)).join("")
      : '<p class="empty-state">مفيش حاجات في المفضلة.</p>';
  }
}

function setProfileTab(tab) {
  document.querySelectorAll(".profile-tab").forEach(button => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });

  document.querySelectorAll(".profile-pane").forEach(pane => {
    pane.hidden = pane.dataset.pane !== tab;
  });
}

async function openProfile() {
  if (!currentUser) return;

  const initial = (currentUser.user_metadata?.full_name || currentUser.email || "؟")
    .trim()
    .charAt(0)
    .toUpperCase();

  $("profileAvatar").textContent = initial;
  $("profileTitle").textContent =
    currentUser.user_metadata?.full_name || "حسابي";
  $("profileEmail").textContent = currentUser.email || "";

  setProfileTab("ads");
  renderProfileLists();

  openModal("profileModal");

  await loadProfile();
}

$("profileTabs")?.addEventListener("click", (event) => {
  const tab = event.target.closest(".profile-tab");
  if (!tab) return;

  setProfileTab(tab.dataset.tab);
});

$("profileModal")?.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-paction]");
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.paction;

  if (action === "details") {
    closeModal("profileModal");
    showAdDetails(id);
    return;
  }

  if (action === "edit") {
    closeModal("profileModal");
    await editAd(id);
    return;
  }

  if (action === "delete") {
    await deleteAd(id);
    renderProfileLists();
    return;
  }

  if (action === "unfavorite") {
    toggleFavorite(id);
    renderProfileLists();
    return;
  }
});

// ========================================
// 17. تسجيل الخروج
// ========================================

$("logoutBtn")?.addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  currentUser = null;
  updateLoginButton();

  closeModal("profileModal");
  await loadAds();

  alert("تم تسجيل الخروج.");
});

// ========================================
// 18. المظهر الداكن والفاتح
// ========================================

$("themeToggle")?.addEventListener("click", () => {
  document.body.classList.toggle("light");

  localStorage.setItem(
    "bey3ha_theme",
    document.body.classList.contains("light") ? "light" : "dark"
  );
});

if (localStorage.getItem("bey3ha_theme") === "light") {
  document.body.classList.add("light");
}

// ========================================
// 19. إغلاق النوافذ
// ========================================

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.close);
  });
});

document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      modal.classList.remove("show");
    }
  });
});

// ========================================
// 20. القائمة على الموبايل
// ========================================

$("menuToggle")?.addEventListener("click", () => {
  document.querySelector(".header-actions")?.classList.toggle("open");
});

// ========================================
// 21. بدء تشغيل الموقع
// ========================================

async function startApp() {
  if (
    SUPABASE_KEY === "ضع_المفتاح_العام_هنا" ||
    !SUPABASE_KEY.startsWith("sb_publishable_")
  ) {
    console.warn("ضع مفتاح Supabase العام في أعلى الملف.");
  }

  await refreshUser();
  await loadAds();
}

startApp();
