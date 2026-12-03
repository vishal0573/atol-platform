import { AppException } from '../../../common/exceptions/app.exception';

/**
 * Small typed transition table (docs/product/04 section 1). `table[from][action] = to`; an array lists the legal
 * targets for actions whose target depends on data (e.g. resume, derived placement status).
 */
export type TransitionTable<S extends string, A extends string> = Readonly<
  Record<S, Partial<Record<A, S | readonly S[]>>>
>;

export class StateMachine<S extends string, A extends string> {
  constructor(
    readonly name: string,
    private readonly table: TransitionTable<S, A>,
  ) {}

  targets(from: S, action: A): readonly S[] {
    const t = this.table[from]?.[action];
    if (!t) return [];
    return Array.isArray(t) ? (t as readonly S[]) : [t as S];
  }

  can(from: S, action: A): boolean {
    return this.targets(from, action).length > 0;
  }

  actionsFrom(from: S): A[] {
    return Object.keys(this.table[from] ?? {}) as A[];
  }

  /** Legal target for `action` (optionally the one the caller computed); 422 INVALID_STATE_TRANSITION otherwise. */
  next(from: S, action: A, wanted?: S): S {
    const targets = this.targets(from, action);
    const to = wanted ?? targets[0];
    if (!to || !targets.includes(to)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: this.name,
        from,
        action,
        allowed: this.actionsFrom(from).join(', '),
      });
    }
    return to;
  }
}
