import { Check } from 'lucide-react';
import { checkPassword, type PasswordChecks } from '../../lib/password';

const rules: { key: Exclude<keyof PasswordChecks, 'byteLimit'>; label: string }[] = [
  { key: 'length', label: 'At least 8 characters' },
  { key: 'lowercase', label: '1 lowercase letter' },
  { key: 'uppercase', label: '1 uppercase letter' },
  { key: 'digit', label: '1 number' },
  { key: 'special', label: '1 special character' },
];

export function PasswordChecklist({
  password,
  className = '',
}: {
  password: string;
  className?: string;
}) {
  const checks = checkPassword(password);
  return (
    <div className={`grid grid-cols-2 gap-x-3 gap-y-1 ${className}`} aria-live="polite">
      {rules.map(({ key, label }) => {
        const passed = checks[key];
        return (
          <span
            key={key}
            className={`flex items-center gap-1.5 text-[10.5px] leading-4 ${
              passed ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'text-app-muted'
            }`}
          >
            <span
              className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border ${
                passed
                  ? 'border-emerald-500/30 bg-emerald-500/15'
                  : 'border-app-border/20 bg-app-panel'
              }`}
            >
              {passed && <Check size={9} strokeWidth={3} />}
            </span>
            {label}
          </span>
        );
      })}
      {!checks.byteLimit && (
        <span className="col-span-2 text-[10.5px] font-medium text-app-danger">
          Use 72 bytes or fewer.
        </span>
      )}
    </div>
  );
}
