import { Github, Linkedin } from 'lucide-react';

const profiles = [
  { label: 'GitHub', href: 'https://github.com/hasbeejay', icon: Github },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/hasbeejay/', icon: Linkedin },
];

export function CreatorCredit() {
  return (
    <div className="space-y-2 text-xs">
      <p className="text-app-muted"><strong className="text-app-text">Haseeb Jalil</strong> · Software Engineer | Designer &amp; Developer</p>
      <p className="max-w-prose leading-relaxed text-app-muted">
        I’m a computer science student at Air University, Islamabad. My idea for Arcivo was a personal internet archive — a home for everything worth keeping from the web, organized like a desktop and easy to find again.
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {profiles.map(({ label, href, icon: Icon }) => (
          <a key={label} href={href} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-sm font-semibold text-app-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
            <Icon aria-hidden="true" size={14} />
            {label}
          </a>
        ))}
      </div>
    </div>
  );
}
