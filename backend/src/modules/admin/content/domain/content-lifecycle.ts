import {
  ContentLifecycleStatus,
} from "../../../../../generated/prisma/client.js";
import { ConflictError } from "../../../../common/errors/app-error.js";

const ALLOWED_TRANSITIONS: Record<
  ContentLifecycleStatus,
  ReadonlySet<ContentLifecycleStatus>
> = {
  [ContentLifecycleStatus.DRAFT]: new Set([ContentLifecycleStatus.IN_REVIEW]),
  [ContentLifecycleStatus.REJECTED]: new Set([
    ContentLifecycleStatus.IN_REVIEW,
  ]),
  [ContentLifecycleStatus.IN_REVIEW]: new Set([
    ContentLifecycleStatus.APPROVED,
    ContentLifecycleStatus.REJECTED,
  ]),
  [ContentLifecycleStatus.APPROVED]: new Set([
    ContentLifecycleStatus.PUBLISHED,
  ]),
  [ContentLifecycleStatus.PUBLISHED]: new Set([
    ContentLifecycleStatus.ARCHIVED,
  ]),
  [ContentLifecycleStatus.ARCHIVED]: new Set(),
};

const EDITABLE_STATES = new Set<ContentLifecycleStatus>([
  ContentLifecycleStatus.DRAFT,
  ContentLifecycleStatus.REJECTED,
]);

export function initialLifecycleState(
  isPublished: boolean
): ContentLifecycleStatus {
  return isPublished
    ? ContentLifecycleStatus.PUBLISHED
    : ContentLifecycleStatus.DRAFT;
}

export function isEditableContentState(
  state: ContentLifecycleStatus
): boolean {
  return EDITABLE_STATES.has(state);
}

export function assertContentTransition(
  fromState: ContentLifecycleStatus,
  toState: ContentLifecycleStatus
): void {
  if (!ALLOWED_TRANSITIONS[fromState].has(toState)) {
    throw new ConflictError(
      `Invalid content lifecycle transition: ${fromState} -> ${toState}.`
    );
  }
}

export function assertContentEditable(
  state: ContentLifecycleStatus
): void {
  if (!isEditableContentState(state)) {
    throw new ConflictError(
      `Content in ${state} state cannot be edited; only DRAFT or REJECTED content may be edited.`
    );
  }
}
