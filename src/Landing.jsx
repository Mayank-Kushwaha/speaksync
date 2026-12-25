import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  ArrowSquareOut,
  Coffee,
  Copy,
  Desktop,
  DeviceMobile,
  GitFork,
  GithubLogo,
  LockKey,
  Microphone,
  SignIn,
  Star,
  Translate,
  Waveform,
  WifiSlash,
} from '@phosphor-icons/react';
import { LINKS } from './links.js';
import { ThemeToggle } from './theme.jsx';
import './landing.css';

// Reveal sections as they enter the viewport. IntersectionObserver, not a
// scroll listener; under reduced motion the CSS shows everything at once.
function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const els = root.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('in'));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.15 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return ref;
}

const ext = { target: '_blank', rel: 'noopener noreferrer' };

function Nav() {
  return (
    <header className="l-nav">
      <div className="l-wrap l-nav-inner">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" width="28" height="28" />
          SpeakSync
        </a>
        <nav className="l-links" aria-label="Sections">
          <a href="#features">Features</a>
          <a href="#how">How to use</a>
          <a href="#case-study">Case study</a>
        </nav>
        <div className="top-actions">
          <ThemeToggle />
          <a className="btn ghost small icon-only-sm" href={LINKS.repo} {...ext} aria-label="SpeakSync on GitHub">
            <GithubLogo size={18} />
            <span className="hide-sm">GitHub</span>
          </a>
          <a className="btn small" href="/app">
            Open app
          </a>
        </div>
      </div>
    </header>
  );
}

// Live preview built from the app's own styles: a phone recording on the
// left, the same text arriving on the PC on the right. Example text only.
function HeroDemo() {
  return (
    <div className="demo" aria-label="Example: a clip recorded on a phone appears on a computer">
      <div className="demo-phone">
        <div className="demo-label">
          <DeviceMobile size={16} /> Phone
        </div>
        <div className="demo-mic" aria-hidden="true">
          <Microphone size={30} weight="fill" />
        </div>
        <div className="demo-bars" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} style={{ animationDelay: `${(i % 7) * 90}ms` }} />
          ))}
        </div>
        <p className="demo-hint">Listening</p>
      </div>

      <div className="demo-link" aria-hidden="true">
        <span />
      </div>

      <div className="demo-pc">
        <div className="demo-label">
          <Desktop size={16} /> Office PC
        </div>
        <div className="item latest fresh demo-card">
          <span className="badge">New from Android phone</span>
          <p className="item-text">
            Login page ka button mobile par chhota hai, usko thoda bada kar do aur dark mode bhi check karo.
          </p>
          <div className="row">
            <span className="btn small demo-copy">
              <Copy size={16} /> Copy
            </span>
            <span className="muted">just now</span>
          </div>
        </div>
        <p className="demo-caption">Example text. Sync takes a second or two.</p>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="l-hero l-wrap">
      <div className="l-hero-copy reveal">
        <p className="eyebrow">For English, Hindi and Hinglish</p>
        <h1>
          Speak on your phone.
          <br />
          <em>Paste</em> on your PC.
        </h1>
        <p className="l-sub">
          Dictate prompts in English, Hindi or Hinglish. Clean Roman text lands on every signed-in device within seconds.
        </p>
        <div className="l-ctas">
          <a className="btn" href={LINKS.fork} {...ext}>
            <GitFork size={18} /> Fork on GitHub
          </a>
          <a className="btn ghost" href="#how">
            How it works <ArrowRight size={16} />
          </a>
        </div>
      </div>
      <div className="l-hero-visual reveal">
        <HeroDemo />
      </div>
    </section>
  );
}

const PROBLEMS = [
  ['The office PC has no microphone.', 'Your phone becomes the mic. The PC only needs a browser tab.'],
  ['Dictation apps write Hindi in Devanagari, or translate it into English.', 'Hindi comes out in Roman script, the way you type Hinglish.'],
  ['Moving text between devices means emailing yourself.', 'By the time you look at the PC, the text is already there.'],
];

function Solves() {
  return (
    <section className="l-solves l-wrap" aria-labelledby="solves-title">
      <h2 id="solves-title" className="l-statement reveal">
        The best prompts get spoken out loud. The IDE is on another machine.
      </h2>
      <div className="l-pairs">
        {PROBLEMS.map(([problem, fix]) => (
          <div className="l-pair reveal" key={problem}>
            <p className="l-problem">{problem}</p>
            <p className="l-fix">{fix}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="l-section l-wrap" aria-labelledby="features-title">
      <h2 id="features-title" className="l-h2 reveal">
        Built for the way you actually talk.
      </h2>
      <div className="bento">
        <article className="cell cell-sync reveal">
          <div className="cell-head">
            <Waveform size={22} />
            <h3>Multi-device sync</h3>
          </div>
          <p>Record on any signed-in device. Every other device receives the text live, with a "New" badge until you copy it.</p>
          <div className="sync-strip" aria-hidden="true">
            <span className="chip">
              <DeviceMobile size={16} /> Phone
            </span>
            <span className="sync-line" />
            <span className="chip">
              <Desktop size={16} /> Office PC
            </span>
            <span className="sync-line" />
            <span className="chip">
              <Desktop size={16} /> Laptop
            </span>
          </div>
        </article>

        <article className="cell cell-script reveal">
          <div className="cell-head">
            <Translate size={22} />
            <h3>Always Roman script</h3>
          </div>
          <p>Hindi is written the way you type it. Any stray Devanagari is converted.</p>
          <div className="script-demo" aria-label="Example conversion">
            <span lang="hi">मैं घर जा रहा हूँ</span>
            <ArrowRight size={14} aria-hidden="true" />
            <span>main ghar ja raha hoon</span>
          </div>
        </article>

        <article className="cell cell-boost reveal">
          <div className="cell-head">
            <Microphone size={22} />
            <h3>Hears whispers</h3>
          </div>
          <p>Voice boost lifts quiet speech, and silent clips are never sent.</p>
          <div className="level" aria-hidden="true">
            {[18, 34, 52, 70, 46, 82, 60, 38, 24, 44, 66, 30].map((h, i) => (
              <span key={i} style={{ height: `${h}%` }} />
            ))}
          </div>
        </article>

        <article className="cell reveal">
          <div className="cell-head">
            <WifiSlash size={22} />
            <h3>Works offline</h3>
          </div>
          <p>No signal? The clip waits on the phone and sends itself when you reconnect.</p>
          <span className="pill-status">1 waiting to send</span>
        </article>

        <article className="cell reveal">
          <div className="cell-head">
            <LockKey size={22} />
            <h3>Private by default</h3>
          </div>
          <p>Database rules let each account read only its own transcripts. Audio is sent to Groq for transcription and SpeakSync never stores it.</p>
        </article>

        <article className="cell cell-wide reveal">
          <div className="cell-head">
            <Copy size={22} />
            <h3>Edit, copy, done</h3>
          </div>
          <p>
            Fix a word before copying, or let the PC copy new text for you. The tab title shows when something new arrives,
            and history clears itself after 7 days.
          </p>
        </article>
      </div>
    </section>
  );
}

const STEPS = [
  { icon: SignIn, title: 'Sign in', body: 'Open the app on your phone and your PC and sign in with GitHub on both.' },
  { icon: Microphone, title: 'Speak', body: 'Tap the mic and talk in English, Hindi or Hinglish. Tap again to stop.' },
  { icon: Copy, title: 'Paste', body: 'The text appears on the PC in a second or two. Copy it into your IDE.' },
  { icon: DeviceMobile, title: 'Install', body: 'Add it to your home screen so the mic is one tap away, even offline.' },
];

function HowTo() {
  return (
    <section id="how" className="l-section l-wrap" aria-labelledby="how-title">
      <h2 id="how-title" className="l-h2 reveal">
        From your voice to your IDE.
      </h2>
      <ol className="steps">
        {STEPS.map(({ icon: Icon, title, body }) => (
          <li className="step reveal" key={title}>
            <span className="step-icon">
              <Icon size={22} />
            </span>
            <h3>{title}</h3>
            <p>{body}</p>
          </li>
        ))}
      </ol>
      <p className="l-note reveal">
        The hosted app is locked to my GitHub account. To use it yourself, fork the repo and deploy your own copy on free
        tiers. The README covers every step.
      </p>
    </section>
  );
}

// Every number below was measured on my own 20 test recordings (samples/results.md
// in the repo) or read from the live app.
const SETTINGS = [
  { name: 'large-v3, English mode + Hinglish prompt', wer: '8.3%', roman: '100%', pick: true },
  { name: 'large-v3, same with the first prompt', wer: '10.6%', roman: '100%' },
  { name: 'large-v3-turbo, English mode + prompt', wer: '22.4%', roman: '100%' },
  { name: 'large-v3, Hindi mode', wer: '92.9%', roman: '12%' },
];

const STACK = ['React 19', 'Vite', 'Vercel Functions', 'Groq Whisper large-v3', 'Supabase Auth', 'Postgres + RLS', 'Supabase Realtime', 'pg_cron', 'IndexedDB', 'Service worker'];

function CaseStudy() {
  return (
    <section id="case-study" className="l-section l-wrap" aria-labelledby="case-title">
      <div className="case-intro reveal">
        <p className="eyebrow">Case study</p>
        <h2 id="case-title" className="l-h2">
          How it is made.
        </h2>
        <p className="l-body">
          I recorded 20 sentences in English, Hindi and Hinglish, at normal volume, quietly and whispered. Then I ran every
          one through each Whisper setting and scored the text against what I actually said.
        </p>
      </div>

      <div className="case-grid">
        <figure className="case-table reveal">
          <table>
            <thead>
              <tr>
                <th scope="col">Setting</th>
                <th scope="col">Word errors</th>
                <th scope="col">Roman script</th>
              </tr>
            </thead>
            <tbody>
              {SETTINGS.map((s) => (
                <tr key={s.name} className={s.pick ? 'pick' : ''}>
                  <th scope="row">
                    {s.name}
                    {s.pick && <span className="badge">In use</span>}
                  </th>
                  <td>{s.wer}</td>
                  <td>{s.roman}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <figcaption>Same 20 recordings for every row. Lower word errors is better.</figcaption>
        </figure>

        <div className="findings">
          <div className="finding reveal">
            <h3>Hindi mode writes Devanagari</h3>
            <p>Asking for Hindi returned Devanagari script. English mode with a Hinglish prompt was the only setting that stayed fully Roman.</p>
          </div>
          <div className="finding reveal">
            <h3>The fast model translates</h3>
            <p>
              Turbo turned "Main abhi meeting mein hoon" into "I am in meeting now". SpeakSync uses large-v3 only, with no
              fallback to turbo.
            </p>
          </div>
          <div className="finding reveal">
            <h3>Upload size was the delay</h3>
            <p>A 9-second MP3 was about 350 KB. Recording Opus at 32 kbps brought a real 5.7-second clip down to 21 KB, back as text in 2.7 seconds.</p>
          </div>
        </div>
      </div>

      <div className="stack reveal" aria-label="Built with">
        {STACK.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
    </section>
  );
}

function OpenSource() {
  return (
    <section className="l-wrap" aria-labelledby="oss-title">
      <div className="oss reveal">
        <h2 id="oss-title">Fork it and run your own.</h2>
        <p>Open source and free to run on the free tiers of Groq, Supabase and Vercel.</p>
        <div className="l-ctas">
          <a className="btn" href={LINKS.fork} {...ext}>
            <GitFork size={18} /> Fork on GitHub
          </a>
          <a className="btn ghost" href={LINKS.repo} {...ext}>
            <Star size={18} /> Star the repo
          </a>
          <a className="btn ghost" href={LINKS.coffee} {...ext}>
            <Coffee size={18} /> Buy me a coffee
          </a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="l-foot">
      <div className="l-wrap l-foot-inner">
        <p>
          Built by{' '}
          <a href={LINKS.portfolio} {...ext}>
            Mayank Kushwaha
          </a>
          .
        </p>
        <nav aria-label="Elsewhere">
          <a href={LINKS.github} {...ext}>
            <GithubLogo size={16} /> GitHub
          </a>
          <a href={LINKS.repo} {...ext}>
            Source <ArrowSquareOut size={14} />
          </a>
          <a href={LINKS.coffee} {...ext}>
            <Coffee size={16} /> Coffee
          </a>
          <a href="/app">Open app</a>
        </nav>
      </div>
    </footer>
  );
}

export default function Landing() {
  const ref = useReveal();
  return (
    <div ref={ref} className="landing">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        <Solves />
        <Features />
        <HowTo />
        <CaseStudy />
        <OpenSource />
      </main>
      <Footer />
    </div>
  );
}
