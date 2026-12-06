import { useMemo, useState } from 'react';
import ApperIcon from '@/components/ApperIcon';
import { useFunction } from '@/hooks/useFunction';

export const route = {
  path: '/',
  layout: 'public',
  access: 'public',
};

const challengeTemplates = [
  {
    title: 'Find the highest value',
    prompt: 'Which category has the highest value?',
    explanation: 'Compare the height of every bar and select the category with the largest underlying value.',
  },
  {
    title: 'Calculate the difference',
    prompt: 'What is the difference between the highest and lowest values?',
    explanation: 'Subtract the smallest source value from the largest source value.',
  },
  {
    title: 'Identify the trend',
    prompt: 'Which category has the second-highest value?',
    explanation: 'Rank the source values from largest to smallest and select the second entry.',
  },
];

const baseCategories = ['North', 'South', 'East', 'West', 'Central', 'Coastal'];

function buildDataset(seed) {
  return baseCategories.map((name, index) => ({
    name,
    value: 18 + ((seed * 17 + index * 23 + index * index * 7) % 79),
  }));
}

function getAnswer(data, challengeIndex) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  if (challengeIndex === 0) return sorted[0].name;
  if (challengeIndex === 1) return String(sorted[0].value - sorted[sorted.length - 1].value);
  return sorted[1].name;
}

function normalize(value) {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isAnswerCorrect(answer, expected) {
  if (/^-?\d+(\.\d+)?$/.test(String(expected))) {
    const numericAnswer = String(answer).match(/-?\d+(\.\d+)?/);
    return Boolean(numericAnswer) && Number(numericAnswer[0]) === Number(expected);
  }
  const cleaned = normalize(answer).replace(/[^a-z0-9\s]/g, ' ');
  return cleaned === normalize(expected) || cleaned.split(/\s+/).includes(normalize(expected));
}

async function renderChartToPng(data, seed) {
  const width = 1000;
  const height = 620;
  const chartTop = 105;
  const chartBottom = 500;
  const chartHeight = chartBottom - chartTop;
  const barWidth = 88;
  const gap = 52;
  const totalWidth = data.length * barWidth + (data.length - 1) * gap;
  const startX = (width - totalWidth) / 2;
  const maxValue = Math.max(...data.map((item) => item.value));
  const bars = data.map((item, index) => {
    const barHeight = (item.value / 100) * chartHeight;
    const x = startX + index * (barWidth + gap);
    const y = chartBottom - barHeight;
    const fill = item.value === maxValue ? '#176b70' : '#d18a58';
    return `<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="9" fill="${fill}"/><text x="${x + barWidth / 2}" y="${y - 16}" text-anchor="middle" font-size="24" font-weight="700" fill="#263238">${item.value}</text><text x="${x + barWidth / 2}" y="${chartBottom + 42}" text-anchor="middle" font-size="22" fill="#52616b">${item.name}</text>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/><text x="${width / 2}" y="48" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#172b32">Regional performance · Task ${seed}</text><line x1="90" y1="${chartBottom}" x2="910" y2="${chartBottom}" stroke="#aab5bb" stroke-width="2"/><line x1="90" y1="${chartTop}" x2="90" y2="${chartBottom}" stroke="#aab5bb" stroke-width="2"/>${bars}<text x="${width / 2}" y="590" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" fill="#68777e">Synthetic benchmark chart · Values are visible in the image</text></svg>`;
  const blobUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = blobUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not available');
    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export default function Home() {
  const [seed, setSeed] = useState(1);
  const [challengeIndex, setChallengeIndex] = useState(0);
  const [evaluations, setEvaluations] = useState([]);
  const [aiResult, setAiResult] = useState(null);
  const [showGroundTruth, setShowGroundTruth] = useState(false);
  const [notice, setNotice] = useState('');
  const { invoke: analyzeVisual, loading: analyzing } = useFunction(import.meta.env.VITE_ANALYZE_VISUAL);

  const dataset = useMemo(() => buildDataset(seed), [seed]);
  const challenge = challengeTemplates[challengeIndex];
  const expectedAnswer = useMemo(() => getAnswer(dataset, challengeIndex), [dataset, challengeIndex]);
  const accuracy = evaluations.length
    ? Math.round((evaluations.filter((item) => item.correct).length / evaluations.length) * 100)
    : 0;
  const maxValue = Math.max(...dataset.map((item) => item.value));

  function generateChallenge() {
    setSeed((value) => value + 1);
    setAiResult(null);
    setShowGroundTruth(false);
    setNotice('A new reproducible visual task has been generated.');
  }

  async function runVisionAnalysis() {
    setAiResult(null);
    setShowGroundTruth(false);
    setNotice('Rendering the chart image and sending it to the vision model…');
    try {
      const imageDataUrl = await renderChartToPng(dataset, seed);
      const response = await analyzeVisual({
        imageDataUrl,
        question: challenge.prompt,
        challengeTitle: challenge.title,
      });
      if (!response || !response.answer) {
        setNotice('The live vision test did not complete. Sign in and check that OPENAI_API_KEY is configured in the Apper project secrets.');
        return;
      }
      const answer = String(response.answer).trim();
      const correct = isAnswerCorrect(answer, expectedAnswer);
      setAiResult(response);
      setEvaluations((items) => [
        {
          id: Date.now(),
          correct,
          challenge: challenge.title,
          answer,
          expected: expectedAnswer,
        },
        ...items,
      ]);
      setShowGroundTruth(true);
      setNotice(correct ? 'The vision model read the chart correctly.' : 'The vision model misread this visual task.');
    } catch (error) {
      setNotice('Could not prepare the chart image. Please generate the task again and retry.');
    }
  }

  function changeChallenge(index) {
    setChallengeIndex(index);
    setAiResult(null);
    setShowGroundTruth(false);
    setNotice('');
  }

  return (
    <main>
      <section className="relative overflow-hidden border-b border-border">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-highlight/10 blur-3xl" />
        <div className="mx-auto grid max-w-[1440px] gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-8">
          <div className="relative">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-highlight/25 bg-highlight/5 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-highlight">
              <span className="h-1.5 w-1.5 rounded-full bg-highlight" />
              Visual reasoning benchmark
            </div>
            <h1 className="max-w-3xl font-heading text-5xl font-semibold leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">
              Does AI actually <span className="italic text-highlight">see</span> what it claims?
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">
              Generate visual reasoning tasks, verify answers against known data, and measure where multimodal models succeed or struggle.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#challenge" className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-sm transition hover:brightness-95">
                Try a benchmark <ApperIcon name="ArrowUpRight" size={17} />
              </a>
              <a href="#methodology" className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-border bg-card px-5 py-3 text-sm font-bold transition hover:bg-accent">
                How it works <ApperIcon name="ChevronRight" size={17} />
              </a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2"><ApperIcon name="ShieldCheck" size={16} className="text-success" /> Deterministic ground truth</span>
              <span className="inline-flex items-center gap-2"><ApperIcon name="RefreshCw" size={16} className="text-highlight" /> Reproducible tasks</span>
            </div>
          </div>
          <div className="relative rounded-2xl border border-border bg-card p-5 shadow-md sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Benchmark preview</p>
                <h2 className="mt-1 font-heading text-2xl font-semibold">Visual reasoning / 001</h2>
              </div>
              <span className="rounded-md bg-success-muted px-2.5 py-1 text-xs font-bold text-success">Verified data</span>
            </div>
            <div className="mt-8 flex h-44 items-end justify-around gap-3 border-b border-l border-border px-3 pb-0">
              {[42, 76, 55, 92, 66, 34].map((height, index) => (
                <div key={index} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <div className={index === 3 ? 'w-full max-w-10 rounded-t-md bg-primary' : 'w-full max-w-10 rounded-t-md bg-highlight/65'} style={{ height: height + '%' }} />
                  <span className="pb-2 text-[10px] text-muted-foreground">{['N', 'S', 'E', 'W', 'C', 'Co'][index]}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Question</span>
              <span className="font-semibold">Which bar is tallest?</span>
            </div>
            <div className="mt-3 rounded-lg bg-muted p-3 text-sm">
              <span className="font-semibold text-highlight">Ground truth:</span> West
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Tasks generated" value={String(seed)} detail="In this session" icon="Layers3" />
          <Metric label="Evaluations run" value={String(evaluations.length)} detail="Submitted model answers" icon="Activity" />
          <Metric label="Session accuracy" value={evaluations.length ? accuracy + '%' : '—'} detail="Based on evaluated answers" icon="Target" />
          <Metric label="Verified answers" value={String(seed)} detail="Calculated from source data" icon="ShieldCheck" />
        </div>
      </section>

      <section id="challenge" className="scroll-mt-24 border-y border-border bg-muted/45">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-highlight">Interactive lab</p>
              <h2 className="mt-2 font-heading text-4xl font-semibold tracking-tight">Run a visual challenge</h2>
              <p className="mt-2 max-w-2xl text-muted-foreground">A fresh synthetic chart, a question, and an answer calculated independently from its source dataset.</p>
            </div>
            <button type="button" onClick={generateChallenge} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-highlight px-4 py-2.5 text-sm font-bold text-highlight-foreground transition hover:brightness-110">
              <ApperIcon name="Sparkles" size={16} /> Generate new task
            </button>
          </div>

          <div className="mt-8 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.15em] text-muted-foreground">Synthetic dataset / seed {seed}</p>
                  <h3 className="mt-1 font-heading text-2xl font-semibold">Regional performance</h3>
                </div>
                <span className="rounded-full border border-success-border bg-success-muted px-3 py-1 text-xs font-bold text-success">Ground truth available</span>
              </div>
              <div className="mt-8 grid h-64 grid-cols-6 items-end gap-2 border-b border-l border-border px-3 pb-0 sm:gap-4 sm:px-5">
                {dataset.map((item, index) => (
                  <div key={item.name} className="flex h-full min-w-0 flex-col items-center justify-end gap-2">
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">{item.value}</span>
                    <div className={item.value === maxValue ? 'w-full max-w-14 rounded-t-md bg-primary transition-all duration-300' : 'w-full max-w-14 rounded-t-md bg-highlight/65 transition-all duration-300'} style={{ height: (item.value / 100 * 78) + '%' }} />
                    <span className="pb-2 text-[10px] font-semibold text-muted-foreground sm:text-xs">{item.name}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Highest value</span>
                <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-highlight/65" /> Other values</span>
                <span>Values are generated from a reproducible seed.</span>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-[0.15em] text-muted-foreground">Challenge controls</p>
                <span className="text-xs font-semibold text-muted-foreground">Task {String(seed).padStart(3, '0')}</span>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {challengeTemplates.map((item, index) => (
                  <button key={item.title} type="button" onClick={() => changeChallenge(index)} className={challengeIndex === index ? 'rounded-md bg-highlight px-3 py-2 text-xs font-bold text-highlight-foreground' : 'rounded-md border border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:bg-accent'}>
                    {['Compare', 'Difference', 'Ranking'][index]}
                  </button>
                ))}
              </div>
              <div className="mt-6 rounded-xl bg-muted p-5">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Question</p>
                <h3 className="mt-2 font-heading text-2xl font-semibold leading-snug">{challenge.prompt}</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{challenge.explanation}</p>
              </div>
              <div className="mt-5 rounded-xl border border-highlight/25 bg-highlight/5 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-highlight">
                  <ApperIcon name="ScanEye" size={17} /> Live vision test
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">VISUALIQ renders this chart as a PNG and sends the image itself to a vision-capable AI. The model never receives the source values or the correct answer.</p>
                <button type="button" onClick={runVisionAnalysis} disabled={analyzing} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60">
                  <ApperIcon name={analyzing ? 'LoaderCircle' : 'ScanEye'} size={17} className={analyzing ? 'animate-spin' : ''} />
                  {analyzing ? 'AI is inspecting the chart…' : 'Run real AI vision test'}
                </button>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">Live analysis requires a signed-in app session and an OpenAI API key saved securely in the project. API usage may incur charges.</p>
                <a href="/login" className="mt-2 inline-flex text-xs font-bold text-highlight underline underline-offset-4">Sign in to run the test</a>
              </div>
              {notice && <p role="status" className="mt-4 rounded-lg border border-border bg-muted px-3 py-2 text-sm">{notice}</p>}
              {aiResult && (
                <div className="mt-4 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-highlight">AI vision response</p>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold">{aiResult.model || 'Vision model'}</span>
                  </div>
                  <p className="mt-2 text-xl font-bold text-foreground">{aiResult.answer}</p>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{aiResult.explanation}</p>
                </div>
              )}
              {showGroundTruth && (
                <div className="mt-4 rounded-xl border border-success-border bg-success-muted p-4">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-success">Deterministic ground truth</p>
                  <p className="mt-1 text-xl font-bold text-foreground">{expectedAnswer}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Calculated independently from the source dataset. The AI never receives this value.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section id="reports" className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-highlight">Evaluation history</p>
            <h2 className="mt-2 font-heading text-4xl font-semibold tracking-tight">Results that explain performance</h2>
          </div>
          <p className="text-sm text-muted-foreground">This session only · Not a persisted benchmark run</p>
        </div>
        <div className="mt-7 grid gap-6 lg:grid-cols-[0.7fr_1.3fr]">
          <div className="rounded-2xl border border-border bg-card p-6">
            <p className="text-sm font-semibold text-muted-foreground">Session accuracy</p>
            <div className="mt-3 flex items-end gap-2">
              <span className="font-heading text-6xl font-semibold tabular-nums">{evaluations.length ? accuracy : '—'}</span>
              <span className="pb-2 text-lg text-muted-foreground">{evaluations.length ? '%' : 'No runs yet'}</span>
            </div>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-highlight transition-all" style={{ width: accuracy + '%' }} />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-success-muted p-3">
                <p className="text-xs text-success">Correct</p>
                <p className="mt-1 text-2xl font-bold">{evaluations.filter((item) => item.correct).length}</p>
              </div>
              <div className="rounded-lg bg-destructive/10 p-3">
                <p className="text-xs text-destructive">Incorrect</p>
                <p className="mt-1 text-2xl font-bold">{evaluations.filter((item) => !item.correct).length}</p>
              </div>
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <h3 className="font-heading text-xl font-semibold">Recent evaluations</h3>
            </div>
            {evaluations.length ? (
              <div className="divide-y divide-border">
                {evaluations.slice(0, 6).map((item) => (
                  <div key={item.id} className={item.correct ? 'flex flex-wrap items-center justify-between gap-3 bg-success/5 px-5 py-4' : 'flex flex-wrap items-center justify-between gap-3 bg-destructive/5 px-5 py-4'}>
                    <div>
                      <p className="text-sm font-semibold">{item.challenge}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Submitted: {item.answer} · Expected: {item.expected}</p>
                    </div>
                    <span className={item.correct ? 'rounded-full bg-success-muted px-3 py-1 text-xs font-bold text-success' : 'rounded-full bg-destructive/10 px-3 py-1 text-xs font-bold text-destructive'}>
                      {item.correct ? 'Correct' : 'Incorrect'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-6 py-12 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-muted text-muted-foreground"><ApperIcon name="ClipboardList" size={21} /></div>
                <p className="mt-4 font-semibold">No evaluations yet</p>
                <p className="mt-1 text-sm text-muted-foreground">Run a challenge and evaluate an AI answer to see results here.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section id="methodology" className="border-y border-border bg-muted/45">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-highlight">Transparent by design</p>
            <h2 className="mt-2 font-heading text-4xl font-semibold tracking-tight">How VISUALIQ verifies an answer</h2>
            <p className="mt-3 text-muted-foreground">The expected answer is calculated from the original structured data used to draw the chart. The verifier never asks another language model to decide what is correct.</p>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              ['01', 'Generate data', 'Create a structured dataset with a reproducible seed.'],
              ['02', 'Render image', 'Export the visible chart as a PNG image.'],
              ['03', 'AI sees image', 'Send the PNG and question to a vision-capable model without source values.'],
              ['04', 'Verify answer', 'Compare the model response with independently calculated ground truth.'],
            ].map(([number, title, description]) => (
              <div key={number} className="border-t-2 border-highlight bg-card p-5">
                <p className="font-heading text-3xl text-primary">{number}</p>
                <h3 className="mt-4 font-heading text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
              </div>
            ))}
          </div>
          <div className="mt-7 rounded-xl border border-warning-border bg-warning-muted p-5">
            <p className="font-bold text-warning-foreground">Benchmark scope</p>
            <p className="mt-1 text-sm leading-6 text-warning-foreground">Live image analysis is connected to a vision-capable model through a server-side function. This first integration benchmarks synthetic bar charts and keeps results in the current browser session. Broader image types, persistent benchmark datasets, and multi-model comparisons are future extensions.</p>
          </div>
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value, detail, icon }) {
  return (
    <div className="flex items-start gap-4 rounded-xl border border-border bg-card p-5">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-secondary text-highlight">
        <ApperIcon name={icon} size={19} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
        <p className="mt-1 font-heading text-3xl font-semibold tabular-nums">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}