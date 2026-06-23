import { useMemo, useState } from "react";
import foodData from "./foodData.json";

/* =========================================================================
 * GiziKost — perencana makan harian untuk anak kos.
 * Mencocokkan tujuan nutrisi dengan anggaran harian, murni di sisi klien.
 * ========================================================================= */

const rupiah = (n) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n || 0);

const GOALS = [
  {
    id: "deficit",
    title: "Defisit Kalori",
    subtitle: "Menurunkan berat badan",
    hint: "Kalori rendah, protein tinggi, hindari gorengan tepung.",
  },
  {
    id: "surplus",
    title: "Surplus Kalori",
    subtitle: "Menambah berat / massa otot",
    hint: "Porsi padat kalori dengan protein tinggi.",
  },
  {
    id: "maintenance",
    title: "Maintenance",
    subtitle: "Menjaga berat badan",
    hint: "Rasio makronutrisi yang seimbang.",
  },
];

// Setiap slot punya warna aksen agar kartu hasil lebih hidup.
const SLOTS = [
  { key: "sarapan", label: "Sarapan", bar: "bg-amber-400", text: "text-amber-600" },
  { key: "makan siang", label: "Makan Siang", bar: "bg-emerald-500", text: "text-emerald-700" },
  { key: "makan malam", label: "Makan Malam", bar: "bg-indigo-400", text: "text-indigo-600" },
];

/* -------------------------------------------------------------------------
 * Algoritma pemilihan (tanpa API).
 *
 * Setiap slot makan punya kandidat "menu utama" (kalori >= 250 agar minuman /
 * lauk kecil tidak dipilih sebagai menu inti). "kapan saja" boleh mengisi slot
 * mana pun. Karena dataset kecil, kita telusuri seluruh kombinasi (brute-force)
 * lalu pilih kombinasi terbaik yang totalnya TIDAK melebihi anggaran, sesuai
 * skor tujuan pengguna.
 * ------------------------------------------------------------------------- */

const MIN_MAIN_CALORIES = 250;

function candidatesFor(slotKey) {
  return foodData.filter(
    (f) =>
      (f.category === slotKey || f.category === "kapan saja") &&
      f.calories >= MIN_MAIN_CALORIES
  );
}

function totals(meals) {
  return meals.reduce(
    (acc, m) => ({
      price: acc.price + m.price,
      calories: acc.calories + m.calories,
      protein: acc.protein + m.protein,
      carbs: acc.carbs + m.carbs,
      fat: acc.fat + m.fat,
    }),
    { price: 0, calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

// Skor lebih tinggi = kombinasi lebih cocok dengan tujuan.
function scoreCombo(t, goal) {
  if (goal === "deficit") {
    // Utamakan protein, tekan kalori & lemak (lemak tinggi ~ gorengan tepung).
    return t.protein * 10 - t.calories * 0.05 - t.fat * 4;
  }
  if (goal === "surplus") {
    // Utamakan kalori padat + protein tinggi.
    return t.calories * 0.04 + t.protein * 10;
  }
  // maintenance: dekati rasio kalori 25% protein / 50% karbo / 25% lemak,
  // dan dekati total ~2000 kkal.
  const pCal = t.protein * 4;
  const cCal = t.carbs * 4;
  const fCal = t.fat * 9;
  const sum = pCal + cCal + fCal || 1;
  const deviation =
    Math.abs(pCal / sum - 0.25) +
    Math.abs(cCal / sum - 0.5) +
    Math.abs(fCal / sum - 0.25);
  return -deviation * 100 - Math.abs(t.calories - 2000) * 0.01;
}

function planMeals(budget, goal) {
  if (!budget || !goal) return null;

  const pools = SLOTS.map((s) => candidatesFor(s.key));
  const validCombos = [];

  // Kumpulkan semua kombinasi valid (sesuai budget)
  for (const b of pools[0]) {
    for (const l of pools[1]) {
      if (l.id === b.id) continue; // jaga variasi antar slot
      for (const d of pools[2]) {
        if (d.id === b.id || d.id === l.id) continue;

        const meals = [b, l, d];
        const t = totals(meals);
        if (t.price > budget) continue; // batasan mutlak anggaran

        const score = scoreCombo(t, goal);
        validCombos.push({ meals, totals: t, score });
      }
    }
  }

  if (validCombos.length === 0) return null;

  // Sort berdasarkan score (tertinggi dulu)
  validCombos.sort((a, b) => b.score - a.score);

  // Ambil top 30% dari kombinasi terbaik, lalu random dari pool itu
  // Ini membuat hasil lebih variatif tapi tetap berkualitas
  const topCutoff = Math.max(1, Math.ceil(validCombos.length * 0.3));
  const topCombos = validCombos.slice(0, topCutoff);
  const randomIndex = Math.floor(Math.random() * topCombos.length);

  return topCombos[randomIndex];
}

/* ------------------------------- UI bits -------------------------------- */

function MacroPill({ label, value, unit }) {
  return (
    <div className="flex flex-col items-center rounded-lg bg-neutral-100 px-3 py-2">
      <span className="text-sm font-semibold text-neutral-800">
        {value}
        <span className="ml-0.5 text-xs font-normal text-neutral-500">{unit}</span>
      </span>
      <span className="mt-0.5 text-[11px] uppercase tracking-wide text-neutral-500">
        {label}
      </span>
    </div>
  );
}

function MealCard({ slot, meal, delay = 0 }) {
  return (
    <div
      className="group flex animate-fade-up flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-lift"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className={`h-1.5 w-full ${slot.bar}`} />
      <div className="flex flex-1 flex-col p-5">
        <span className={`text-xs font-semibold uppercase tracking-widest ${slot.text}`}>
          {slot.label}
        </span>
        <h3 className="mt-1 text-lg font-semibold leading-snug text-neutral-900">
          {meal.name}
        </h3>
        <span className="mt-1 text-base font-medium text-neutral-700">
          {rupiah(meal.price)}
        </span>

        <div className="mt-4 grid grid-cols-4 gap-2">
          <MacroPill label="Kal" value={meal.calories} unit="" />
          <MacroPill label="Prot" value={meal.protein} unit="g" />
          <MacroPill label="Karbo" value={meal.carbs} unit="g" />
          <MacroPill label="Lemak" value={meal.fat} unit="g" />
        </div>
      </div>
    </div>
  );
}

function GoalCard({ goal, active, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(goal.id)}
      aria-pressed={active}
      className={[
        "flex flex-col rounded-2xl border p-5 text-left transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
        active
          ? "-translate-y-0.5 border-emerald-600 bg-emerald-50 shadow-soft ring-1 ring-emerald-600"
          : "border-neutral-200 bg-white hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-soft",
      ].join(" ")}
    >
      <span
        className={[
          "text-base font-semibold",
          active ? "text-emerald-800" : "text-neutral-900",
        ].join(" ")}
      >
        {goal.title}
      </span>
      <span className="mt-0.5 text-sm text-neutral-600">{goal.subtitle}</span>
      <span className="mt-3 text-xs leading-relaxed text-neutral-500">
        {goal.hint}
      </span>
    </button>
  );
}

/* --------------------------------- App ---------------------------------- */

export default function App() {
  const [budgetInput, setBudgetInput] = useState("");
  const [goal, setGoal] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const budget = Number(budgetInput) || 0;

  const result = useMemo(() => planMeals(budget, goal), [budget, goal, refreshKey]);

  const handleBudgetChange = (e) => {
    setBudgetInput(e.target.value.replace(/\D/g, ""));
  };

  const handleRetryRecommendation = () => {
    setRefreshKey((prev) => prev + 1);
  };

  const showResults = budget > 0 && goal;

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Header */}
        <header className="mb-10">
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            Perencana makan anak kos
          </span>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
            Gizi<span className="text-emerald-700">Kost</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm text-neutral-600 sm:text-base">
            Atur jadwal makan harian sesuai tujuan nutrisi dan anggaran warung-mu.
            Tanpa hitung-hitungan ribet.
          </p>
        </header>

        {/* Tahap 1 — Input */}
        <section className="space-y-8">
          {/* Anggaran */}
          <div>
            <label
              htmlFor="budget"
              className="block text-sm font-semibold text-neutral-800"
            >
              Anggaran harian
            </label>
            <div className="mt-2 flex max-w-xs items-center rounded-xl border border-neutral-300 bg-white shadow-soft transition focus-within:border-emerald-500 focus-within:ring-1 focus-within:ring-emerald-500">
              <span className="pl-4 text-neutral-500">Rp</span>
              <input
                id="budget"
                inputMode="numeric"
                value={budgetInput}
                onChange={handleBudgetChange}
                placeholder="40.000"
                className="w-full rounded-xl bg-transparent px-2 py-3 text-lg font-medium outline-none placeholder:text-neutral-400"
              />
            </div>
            {budget > 0 && (
              <p className="mt-1.5 text-xs text-neutral-500">
                Anggaran terbaca: {rupiah(budget)}
              </p>
            )}
          </div>

          {/* Goal */}
          <div>
            <span className="block text-sm font-semibold text-neutral-800">
              Pilih tujuan
            </span>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              {GOALS.map((g) => (
                <GoalCard
                  key={g.id}
                  goal={g}
                  active={goal === g.id}
                  onSelect={setGoal}
                />
              ))}
            </div>
          </div>
        </section>

        {/* Tahap 2 — Hasil */}
        <section className="mt-12">
          {!showResults && (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-white/60 px-6 py-12 text-center">
              <p className="text-sm text-neutral-500">
                Isi anggaran dan pilih tujuan untuk melihat rekomendasi jadwal
                makan.
              </p>
            </div>
          )}

          {showResults && !result && (
            <div className="animate-fade-up rounded-2xl border border-amber-200 bg-amber-50 px-6 py-10 text-center">
              <p className="text-sm font-medium text-amber-800">
                Anggaran {rupiah(budget)} belum cukup untuk tiga kali makan.
              </p>
              <p className="mt-1 text-xs text-amber-700">
                Coba naikkan sedikit anggarannya.
              </p>
            </div>
          )}

          {showResults && result && (
            <div className="space-y-6">
              <h2 className="animate-fade-up text-2xl font-bold tracking-tight">
                Rekomendasi jadwal makan
              </h2>

              <div className="grid gap-4 md:grid-cols-3">
                {SLOTS.map((slot, i) => (
                  <MealCard
                    key={slot.key}
                    slot={slot}
                    meal={result.meals[i]}
                    delay={i * 90}
                  />
                ))}
              </div>

              {/* Tombol Ulangi Rekomendasi */}
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={handleRetryRecommendation}
                  className="inline-flex items-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md transition duration-200 hover:bg-emerald-700 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                >
                  <svg
                    className="mr-2 h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  Ulangi Rekomendasi
                </button>
              </div>

              {/* Ringkasan */}
              <div
                className="animate-fade-up rounded-2xl border border-neutral-200 bg-white p-6 shadow-soft"
                style={{ animationDelay: "300ms" }}
              >
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <span className="text-xs uppercase tracking-widest text-neutral-500">
                      Total pengeluaran
                    </span>
                    <p className="text-3xl font-bold text-neutral-900">
                      {rupiah(result.totals.price)}
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-700">
                      Sisa {rupiah(budget - result.totals.price)} dari anggaran{" "}
                      {rupiah(budget)}
                    </p>
                  </div>

                  <div className="grid grid-cols-4 gap-3">
                    <MacroPill label="Kalori" value={result.totals.calories} unit="" />
                    <MacroPill label="Protein" value={result.totals.protein} unit="g" />
                    <MacroPill label="Karbo" value={result.totals.carbs} unit="g" />
                    <MacroPill label="Lemak" value={result.totals.fat} unit="g" />
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
