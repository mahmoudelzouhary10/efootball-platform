'use client';

import type { CompetitionRules, CompetitionRulesInput } from '@efp/contracts';
import { Field, Select, TextArea } from '../ui';
import { useTranslations } from '@/lib/copy';

/** Flat form state for the rules document (format, roster, registration, match rules). */
export interface RulesState {
  formatType: 'single_elimination' | 'round_robin' | 'groups_knockout';
  legs: 1 | 2;
  groupCount: number;
  groupLegs: 1 | 2;
  qualifiersPerGroup: number;
  groupDraw: 'snake' | 'pot_draw';
  capacity: number;
  gamesPerEncounter: number;
  win: number;
  draw: number;
  loss: number;
  seedingMethod: 'manual' | 'random_draw';
  rosterMin: number;
  rosterMax: number;
  rosterLock: 'registration_close' | 'scheduled';
  lateAdditions: number;
  approval: 'automatic' | 'manual';
  waitingList: boolean;
  entryCheckIn: boolean;
  resultHours: number;
  noShowMinutes: number;
  postponement: 'not_allowed' | 'within_round_window';
  evidence: 'screenshot' | 'recording' | 'screenshot_or_recording';
  description: string;
  prizeText: string;
  contactUrl: string;
}

export const DEFAULT_RULES: RulesState = {
  formatType: 'single_elimination',
  legs: 1,
  groupCount: 2,
  groupLegs: 1,
  qualifiersPerGroup: 2,
  groupDraw: 'snake',
  capacity: 16,
  gamesPerEncounter: 3,
  win: 3,
  draw: 1,
  loss: 0,
  seedingMethod: 'random_draw',
  rosterMin: 3,
  rosterMax: 6,
  rosterLock: 'registration_close',
  lateAdditions: 1,
  approval: 'automatic',
  waitingList: true,
  entryCheckIn: false,
  resultHours: 24,
  noShowMinutes: 15,
  postponement: 'not_allowed',
  evidence: 'screenshot',
  description: '',
  prizeText: '',
  contactUrl: '',
};

export function rulesFrom(r: CompetitionRules): RulesState {
  const f = r.format;
  return {
    ...DEFAULT_RULES,
    formatType: f.type,
    legs: f.type === 'round_robin' ? f.legs : 1,
    groupCount: f.type === 'groups_knockout' ? f.groupCount : 2,
    groupLegs: f.type === 'groups_knockout' ? f.groupLegs : 1,
    qualifiersPerGroup: f.type === 'groups_knockout' ? f.qualifiersPerGroup : 2,
    groupDraw: f.type === 'groups_knockout' ? f.groupDraw : 'snake',
    capacity: r.capacity,
    gamesPerEncounter: r.gamesPerEncounter,
    win: r.points.win,
    draw: r.points.draw,
    loss: r.points.loss,
    seedingMethod: r.seedingMethod,
    rosterMin: r.roster?.min ?? 3,
    rosterMax: r.roster?.max ?? 6,
    rosterLock: r.roster?.lock ?? 'registration_close',
    lateAdditions: r.roster?.lateAdditions ?? 0,
    approval: r.registration.approval,
    waitingList: r.registration.waitingList,
    entryCheckIn: r.entryCheckIn,
    resultHours: r.deadlines.resultSubmissionHours,
    noShowMinutes: r.deadlines.noShowMinutes,
    postponement: r.deadlines.postponement,
    evidence: r.evidencePolicy,
    description: r.description,
    prizeText: r.prizeText,
    contactUrl: r.contactUrl ?? '',
  };
}

export function rulesInput(s: RulesState, entryType: 'individual' | 'clan'): CompetitionRulesInput {
  const format: CompetitionRulesInput['format'] =
    s.formatType === 'round_robin'
      ? { type: 'round_robin', legs: s.legs }
      : s.formatType === 'groups_knockout'
        ? {
            type: 'groups_knockout',
            groupCount: s.groupCount,
            groupLegs: s.groupLegs,
            qualifiersPerGroup: s.qualifiersPerGroup,
            groupDraw: s.groupDraw,
          }
        : { type: 'single_elimination' };
  return {
    format,
    capacity: s.capacity,
    gamesPerEncounter: entryType === 'clan' ? s.gamesPerEncounter : 1,
    points: { win: s.win, draw: s.draw, loss: s.loss },
    seedingMethod: s.seedingMethod,
    ...(entryType === 'clan'
      ? {
          roster: {
            min: s.rosterMin,
            max: s.rosterMax,
            lock: s.rosterLock,
            lateAdditions: s.lateAdditions,
          },
        }
      : {}),
    deadlines: {
      resultSubmissionHours: s.resultHours,
      noShowMinutes: s.noShowMinutes,
      postponement: s.postponement,
    },
    evidencePolicy: s.evidence,
    registration: { approval: s.approval, waitingList: s.waitingList },
    entryCheckIn: s.entryCheckIn,
    description: s.description,
    prizeText: s.prizeText,
    ...(s.contactUrl.trim() ? { contactUrl: s.contactUrl.trim() } : {}),
  };
}

/** Field errors from the API are keyed by path, e.g. `rules.format.qualifiersPerGroup`. */
export type FieldErrors = Record<string, string[]>;

function err(errors: FieldErrors, ...paths: string[]): string | undefined {
  for (const p of paths) {
    const e = errors[p] ?? errors[`rules.${p}`];
    if (e?.length) return e.join(' ');
  }
  return undefined;
}

const num = (v: string) => (v === '' ? 0 : Number(v));

export function FormatFields({
  s,
  set,
  entryType,
  errors,
}: {
  s: RulesState;
  set: (patch: Partial<RulesState>) => void;
  entryType: 'individual' | 'clan';
  errors: FieldErrors;
}) {
  const t = useTranslations('competitions.form');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
      <Select
        id="format-type"
        label={t('formatType')}
        value={s.formatType}
        onChange={(e) => set({ formatType: e.target.value as RulesState['formatType'] })}
        error={err(errors, 'format', 'format.type')}
      >
        <option value="single_elimination">{t('formats.single_elimination')}</option>
        <option value="round_robin">{t('formats.round_robin')}</option>
        <option value="groups_knockout">{t('formats.groups_knockout')}</option>
      </Select>
      <Field
        id="capacity"
        label={t('capacity')}
        hint={entryType === 'clan' ? t('capacityClanHint') : t('capacityHint')}
        type="number"
        inputMode="numeric"
        min={2}
        max={1024}
        value={s.capacity}
        onChange={(e) => set({ capacity: num(e.target.value) })}
        error={err(errors, 'capacity')}
      />
      {s.formatType === 'round_robin' && (
        <Select
          id="legs"
          label={t('legs')}
          value={s.legs}
          onChange={(e) => set({ legs: Number(e.target.value) as 1 | 2 })}
        >
          <option value={1}>{t('oneLeg')}</option>
          <option value={2}>{t('twoLegs')}</option>
        </Select>
      )}
      {s.formatType === 'groups_knockout' && (
        <>
          <Field
            id="group-count"
            label={t('groupCount')}
            type="number"
            inputMode="numeric"
            min={2}
            max={26}
            value={s.groupCount}
            onChange={(e) => set({ groupCount: num(e.target.value) })}
            error={err(errors, 'format.groupCount')}
          />
          <Field
            id="qualifiers"
            label={t('qualifiers')}
            type="number"
            inputMode="numeric"
            min={1}
            max={7}
            value={s.qualifiersPerGroup}
            onChange={(e) => set({ qualifiersPerGroup: num(e.target.value) })}
            error={err(errors, 'format.qualifiersPerGroup')}
          />
          <Select
            id="group-legs"
            label={t('groupLegs')}
            value={s.groupLegs}
            onChange={(e) => set({ groupLegs: Number(e.target.value) as 1 | 2 })}
          >
            <option value={1}>{t('oneLeg')}</option>
            <option value={2}>{t('twoLegs')}</option>
          </Select>
          <Select
            id="group-draw"
            label={t('groupDraw')}
            value={s.groupDraw}
            onChange={(e) => set({ groupDraw: e.target.value as RulesState['groupDraw'] })}
          >
            <option value="snake">{t('snake')}</option>
            <option value="pot_draw">{t('potDraw')}</option>
          </Select>
        </>
      )}
      <Select
        id="seeding"
        label={t('seeding')}
        value={s.seedingMethod}
        onChange={(e) => set({ seedingMethod: e.target.value as RulesState['seedingMethod'] })}
      >
        <option value="random_draw">{t('randomDraw')}</option>
        <option value="manual">{t('manualSeeds')}</option>
      </Select>
      {entryType === 'clan' && (
        <>
          <Field
            id="games"
            label={t('gamesPerEncounter')}
            hint={t('gamesHint')}
            type="number"
            inputMode="numeric"
            min={1}
            max={9}
            value={s.gamesPerEncounter}
            onChange={(e) => set({ gamesPerEncounter: num(e.target.value) })}
            error={err(errors, 'gamesPerEncounter')}
          />
          <Field
            id="roster-min"
            label={t('rosterMin')}
            type="number"
            inputMode="numeric"
            min={1}
            max={30}
            value={s.rosterMin}
            onChange={(e) => set({ rosterMin: num(e.target.value) })}
            error={err(errors, 'roster', 'roster.min')}
          />
          <Field
            id="roster-max"
            label={t('rosterMax')}
            type="number"
            inputMode="numeric"
            min={1}
            max={30}
            value={s.rosterMax}
            onChange={(e) => set({ rosterMax: num(e.target.value) })}
            error={err(errors, 'roster.max')}
          />
          <Select
            id="roster-lock"
            label={t('rosterLock')}
            value={s.rosterLock}
            onChange={(e) => set({ rosterLock: e.target.value as RulesState['rosterLock'] })}
          >
            <option value="registration_close">{t('lockAtClose')}</option>
            <option value="scheduled">{t('lockScheduled')}</option>
          </Select>
          <Field
            id="late"
            label={t('lateAdditions')}
            hint={t('lateHint')}
            type="number"
            inputMode="numeric"
            min={0}
            max={5}
            value={s.lateAdditions}
            onChange={(e) => set({ lateAdditions: num(e.target.value) })}
          />
        </>
      )}
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">{t('points')}</legend>
        <div className="grid grid-cols-3 gap-3">
          <Field
            id="pts-win"
            label={t('win')}
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            value={s.win}
            onChange={(e) => set({ win: num(e.target.value) })}
          />
          <Field
            id="pts-draw"
            label={t('draw')}
            type="number"
            inputMode="numeric"
            min={0}
            max={10}
            value={s.draw}
            onChange={(e) => set({ draw: num(e.target.value) })}
          />
          <Field
            id="pts-loss"
            label={t('loss')}
            type="number"
            inputMode="numeric"
            min={0}
            max={10}
            value={s.loss}
            onChange={(e) => set({ loss: num(e.target.value) })}
          />
        </div>
        {err(errors, 'points') && (
          <p className="mt-1 text-xs text-danger">{err(errors, 'points')}</p>
        )}
      </fieldset>
    </div>
  );
}

export function RegistrationFields({
  s,
  set,
}: {
  s: RulesState;
  set: (patch: Partial<RulesState>) => void;
}) {
  const t = useTranslations('competitions.form');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
      <Select
        id="approval"
        label={t('approval')}
        value={s.approval}
        onChange={(e) => set({ approval: e.target.value as RulesState['approval'] })}
      >
        <option value="automatic">{t('automatic')}</option>
        <option value="manual">{t('manual')}</option>
      </Select>
      <Select
        id="waitlist"
        label={t('waitingList')}
        value={s.waitingList ? 'yes' : 'no'}
        onChange={(e) => set({ waitingList: e.target.value === 'yes' })}
      >
        <option value="yes">{t('waitlistYes')}</option>
        <option value="no">{t('waitlistNo')}</option>
      </Select>
      <Select
        id="checkin"
        label={t('entryCheckIn')}
        value={s.entryCheckIn ? 'yes' : 'no'}
        onChange={(e) => set({ entryCheckIn: e.target.value === 'yes' })}
      >
        <option value="no">{t('checkInNo')}</option>
        <option value="yes">{t('checkInYes')}</option>
      </Select>
    </div>
  );
}

export function MatchRuleFields({
  s,
  set,
  errors,
}: {
  s: RulesState;
  set: (patch: Partial<RulesState>) => void;
  errors: FieldErrors;
}) {
  const t = useTranslations('competitions.form');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
      <Field
        id="result-hours"
        label={t('resultHours')}
        type="number"
        inputMode="numeric"
        min={1}
        max={168}
        value={s.resultHours}
        onChange={(e) => set({ resultHours: num(e.target.value) })}
      />
      <Field
        id="no-show"
        label={t('noShow')}
        type="number"
        inputMode="numeric"
        min={5}
        max={120}
        value={s.noShowMinutes}
        onChange={(e) => set({ noShowMinutes: num(e.target.value) })}
      />
      <Select
        id="postponement"
        label={t('postponement')}
        value={s.postponement}
        onChange={(e) => set({ postponement: e.target.value as RulesState['postponement'] })}
      >
        <option value="not_allowed">{t('noPostponement')}</option>
        <option value="within_round_window">{t('withinWindow')}</option>
      </Select>
      <Select
        id="evidence"
        label={t('evidence')}
        value={s.evidence}
        onChange={(e) => set({ evidence: e.target.value as RulesState['evidence'] })}
      >
        <option value="screenshot">{t('screenshot')}</option>
        <option value="recording">{t('recording')}</option>
        <option value="screenshot_or_recording">{t('either')}</option>
      </Select>
      <div className="sm:col-span-2">
        <TextArea
          id="description"
          label={t('description')}
          hint={t('descriptionHint')}
          dir="auto"
          maxLength={4000}
          value={s.description}
          onChange={(e) => set({ description: e.target.value })}
          aside={`${s.description.length}/4000`}
        />
      </div>
      <div className="sm:col-span-2">
        <TextArea
          id="prize"
          label={t('prize')}
          dir="auto"
          rows={2}
          maxLength={1000}
          value={s.prizeText}
          onChange={(e) => set({ prizeText: e.target.value })}
        />
      </div>
      <div className="sm:col-span-2">
        <Field
          id="contact"
          label={t('contact')}
          hint={t('contactHint')}
          type="url"
          dir="ltr"
          value={s.contactUrl}
          onChange={(e) => set({ contactUrl: e.target.value })}
          error={err(errors, 'contactUrl')}
        />
      </div>
    </div>
  );
}
