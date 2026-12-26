import { useRef, useState } from 'react';
import { spotlightShortcutLabel } from '../desktop/shortcuts';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUp, ChevronDown, Menu, X } from 'lucide-react';
import { AppIcon, type IconName } from '../desktop/AppIcon';
import { FeatureCards } from './FeatureCards';
import { Keepsakes, ThemeSwitch, Wordmark } from './PublicShell';

const tools: [IconName, string, string, string][] = [
  [
    'finder',
    'Finder',
    'Browse your archive',
    'See articles, videos, music and more in one window. Switch between a grid and a list, or narrow your view with folders and tags.',
  ],
  [
    'new-save',
    'New Save',
    'Keep a link',
    'Paste a URL to preview its title and artwork. Choose a folder, add tags and save it to your desktop.',
  ],
  [
    'notes',
    'Notes',
    'Write alongside a source',
    'Attach a Markdown note to a saved link or start a standalone notebook. Keep the original source close to your own ideas.',
  ],
  [
    'spotlight',
    'Spotlight',
    'Find it in a few keystrokes',
    `Press ${spotlightShortcutLabel} inside your workspace to search your saves and notes without leaving the desktop.`,
  ],
  [
    'settings',
    'Settings',
    'Make it yours',
    'Set a wallpaper, choose a color palette and adjust the size of your dock and desktop icons.',
  ],
  [
    'friday',
    'FRIDAY',
    'Ask about your archive',
    'Select a note or a collection and ask FRIDAY to pull out key ideas or compare sources. AI access requires a configured Gemini key.',
  ],
];

function Start() {
  return (
    <Link className="ink-button" to="/auth?mode=signup">
      Get started free <ArrowRight size={17} />
    </Link>
  );
}

export default function WelcomePage() {
  const tour = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [menu, setMenu] = useState(false);
  const [icon, label, heading, copy] = tools[step];
  function explore(index: number) {
    setMenu(false);
    setStep(index);
    tour.current?.showModal();
  }

  return (
    <main className="public-site" id="top">
      <section className="valley landing">
        <header className="public-nav">
          <Wordmark />
          <nav className={menu ? 'open' : ''} id="public-links" onClick={() => setMenu(false)}>
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <button onClick={() => explore(0)}>Take a tour</button>
          </nav>
          <div className="nav-actions">
            <ThemeSwitch />
            <Link to="/auth">Sign in</Link>
            <Link to="/auth?mode=signup" className="ink-button">
              Get started <ArrowRight size={15} />
            </Link>
            <button
              className="mobile-menu"
              aria-expanded={menu}
              aria-controls="public-links"
              aria-label="Toggle navigation"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
        <Keepsakes />
        <div className="intro">
          <h1>
            Your personal
            <br />
            <em>internet archive.</em>
          </h1>
          <p>
            Save links, organize ideas, and rediscover what you love.
            <br /> All in one beautiful desktop in your browser.
          </p>
          <div className="intro-actions">
            <Start />
            <a href="#how">
              How it works <ChevronDown size={16} />
            </a>
          </div>
        </div>
        <div className="preview-dock" role="group" aria-label="Explore desktop features">
          {tools.map(([image, name], index) => (
            <button key={image} onClick={() => explore(index)} aria-label={name}>
              <AppIcon name={image} size={64} />
              <span>{name}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="guide" id="how">
        <h2>
          How it <em>works.</em>
        </h2>
        <div>
          {[1, 0, 3].map((index, i) => (
            <article key={index}>
              <AppIcon name={tools[index][0]} size={60} />
              <h3>{['Save a link', 'Make it yours', 'Find it again'][i]}</h3>
              <p>
                {
                  [
                    tools[1][3],
                    'Group saves into collections and add a note to remember why each one mattered.',
                    tools[3][3],
                  ][i]
                }
              </p>
            </article>
          ))}
        </div>
      </section>
      <FeatureCards />
      <footer>
        <Wordmark />
        <Start />
        <a href="#top" aria-label="Back to top">
          <ArrowUp />
        </a>
      </footer>
      <dialog
        className="tool-tour"
        ref={tour}
        aria-labelledby="feature-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) tour.current?.close();
        }}
      >
        <div>
          <button className="close-tour" onClick={() => tour.current?.close()} aria-label="Close">
            <X size={20} />
          </button>
          <AppIcon name={icon} size={85} className="tour-app-icon" />
          <small>
            {label} · {step + 1} / {tools.length}
          </small>
          <h2 id="feature-title">{heading}</h2>
          <p>{copy}</p>
          {step < tools.length - 1 ? (
            <button className="ink-button" onClick={() => setStep(step + 1)}>
              Next feature <ArrowRight size={16} />
            </button>
          ) : (
            <Start />
          )}
        </div>
      </dialog>
    </main>
  );
}
