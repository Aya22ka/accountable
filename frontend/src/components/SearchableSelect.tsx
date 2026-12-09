// A searchable select for organizations and contacts: a button that opens a search box and a list.
// Type to filter, arrow keys to move, Enter to choose, Escape to close.
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import styles from "./Fields.module.css";
import type { ControlProps, Option } from "./Fields";

interface SearchableSelectProps extends ControlProps {
  value: number | null;
  onChange: (value: number | null) => void;
  options: Option[];
  placeholder: string;
  /** The label of the "no choice" option, such as "No organization". */
  noneLabel: string;
  searchLabel: string;
  onBlur?: () => void;
  disabled?: boolean;
}

const MAX_SHOWN = 100;

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  noneLabel,
  searchLabel,
  onBlur,
  disabled,
  ...control
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  const selected = options.find((o) => o.value === String(value));
  const choices = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = q
      ? options.filter((o) => o.label.toLowerCase().includes(q) || o.detail?.toLowerCase().includes(q))
      : options;
    return [{ value: "", label: noneLabel } as Option, ...matching.slice(0, MAX_SHOWN)];
  }, [options, query, noneLabel]);

  function choose(option: Option) {
    onChange(option.value === "" ? null : Number(option.value));
    setOpen(false);
  }

  function openChange(next: boolean) {
    setOpen(next);
    if (next) {
      setQuery("");
      const index = choices.findIndex((o) => o.value === String(value ?? ""));
      setActive(Math.max(0, index));
    } else {
      onBlur?.();
    }
  }

  function scrollTo(index: number) {
    listRef.current?.querySelectorAll("[role=option]")[index]?.scrollIntoView?.({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = Math.min(choices.length - 1, active + 1);
      setActive(next);
      scrollTo(next);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const next = Math.max(0, active - 1);
      setActive(next);
      scrollTo(next);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (choices[active]) choose(choices[active]);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
      scrollTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(choices.length - 1);
      scrollTo(choices.length - 1);
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={openChange}>
      <Popover.Trigger asChild disabled={disabled}>
        <button type="button" className={styles.trigger} aria-haspopup="listbox" {...control}>
          <span className={`${styles.triggerText} ${selected ? "" : styles.placeholder}`}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={styles.popover} align="start" sideOffset={4}>
          <input
            className={styles.search}
            role="combobox"
            aria-label={searchLabel}
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={choices[active] ? `${listId}-${active}` : undefined}
            placeholder="Type to search"
            value={query}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(event.target.value ? 1 : 0);
            }}
            onKeyDown={onKeyDown}
          />
          <ul className={styles.list} role="listbox" id={listId} ref={listRef} aria-label={searchLabel}>
            {choices.map((option, index) => (
              <li
                key={option.value || "none"}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.value === String(value ?? "")}
                data-active={index === active}
                className={styles.option}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                <span>
                  {option.label}
                  {option.detail && <span className={styles.optionDetail}> · {option.detail}</span>}
                </span>
                {option.value === String(value ?? "") && <Check size={15} aria-hidden="true" />}
              </li>
            ))}
            {choices.length === 1 && query && <li className={styles.none}>No matches for "{query}"</li>}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
