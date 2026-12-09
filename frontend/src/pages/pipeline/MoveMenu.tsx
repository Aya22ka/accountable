// The card's "⋯" menu (PIPE-3): move to another stage, or up and down in the column, without dragging.
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowDown, ArrowRight, ArrowUp, MoreHorizontal } from "lucide-react";
import { Button } from "../../components/Button";
import menuStyles from "../../components/Menu.module.css";
import { STAGE_LABELS, STAGES, type Stage } from "../../lib/stages";
import styles from "./Pipeline.module.css";

export interface MoveActions {
  onMoveToStage: (stage: Stage) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

export function MoveMenu({ name, stage, onMoveToStage, onMoveUp, onMoveDown }: MoveActions & { name: string; stage: Stage }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" iconOnly size="small" label={`Move ${name}`} className={styles.more}>
          <MoreHorizontal size={16} aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={menuStyles.menu} align="end" sideOffset={4}>
          <DropdownMenu.Label className={menuStyles.menuLabel}>Move to stage</DropdownMenu.Label>
          {STAGES.filter((s) => s !== stage).map((s) => (
            <DropdownMenu.Item key={s} className={menuStyles.menuItem} onSelect={() => onMoveToStage(s)}>
              <ArrowRight size={14} aria-hidden="true" />
              {STAGE_LABELS[s]}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className={menuStyles.menuSeparator} />
          <DropdownMenu.Item className={menuStyles.menuItem} disabled={!onMoveUp} onSelect={() => onMoveUp?.()}>
            <ArrowUp size={14} aria-hidden="true" />
            Move up
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuStyles.menuItem} disabled={!onMoveDown} onSelect={() => onMoveDown?.()}>
            <ArrowDown size={14} aria-hidden="true" />
            Move down
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
