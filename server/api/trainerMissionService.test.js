import assert from 'node:assert/strict';
import test from 'node:test';
import { getTrainerMissionState } from './trainerMissionService.js';

const session = { date: '2026-10-11', startTime: '10:00', endTime: '11:00' };

test('mission state distinguishes upcoming, ongoing and past in the configured timezone', () => {
  assert.equal(getTrainerMissionState(session, { now: new Date('2026-10-11T07:59:59Z'), timeZone: 'Europe/Paris' }), 'upcoming');
  assert.equal(getTrainerMissionState(session, { now: new Date('2026-10-11T08:00:00Z'), timeZone: 'Europe/Paris' }), 'ongoing');
  assert.equal(getTrainerMissionState(session, { now: new Date('2026-10-11T09:00:00Z'), timeZone: 'Europe/Paris' }), 'past');
});

test('mission state uses strict start and inclusive end boundaries', () => {
  assert.equal(getTrainerMissionState(session, { now: new Date('2026-10-11T07:59:59Z'), timeZone: 'Europe/Paris' }), 'upcoming');
  assert.equal(getTrainerMissionState(session, { now: new Date('2026-10-11T08:00:00Z'), timeZone: 'Europe/Paris' }), 'ongoing');
  assert.equal(getTrainerMissionState(session, { now: new Date('2026-10-11T09:00:00Z'), timeZone: 'Europe/Paris' }), 'past');
});

test('mission state returns unknown when date, time or timezone is invalid', () => {
  assert.equal(getTrainerMissionState({ ...session, date: '2026-02-30' }), 'unknown');
  assert.equal(getTrainerMissionState({ ...session, startTime: '' }), 'unknown');
  assert.equal(getTrainerMissionState({ ...session, endTime: '10:00' }), 'unknown');
  assert.equal(getTrainerMissionState(session, { now: new Date(), timeZone: 'Not/AZone' }), 'unknown');
});

test('mission state follows the configured timezone rather than UTC', () => {
  const now = new Date('2026-10-11T08:30:00Z');
  assert.equal(getTrainerMissionState(session, { now, timeZone: 'Europe/Paris' }), 'ongoing');
  assert.equal(getTrainerMissionState(session, { now, timeZone: 'UTC' }), 'upcoming');
});

test('mission state is unknown for nonexistent or ambiguous local times at DST transitions', () => {
  assert.equal(getTrainerMissionState({ date: '2026-03-29', startTime: '02:30', endTime: '03:30' }), 'unknown');
  assert.equal(getTrainerMissionState({ date: '2026-10-25', startTime: '02:30', endTime: '03:30' }), 'unknown');
});
test('explicit end date supports overnight and multi-day sessions without guessing',()=>{
 const night={date:'2027-01-10',endDate:'2027-01-11',startTime:'22:00',endTime:'06:00'};
 assert.equal(getTrainerMissionState(night,{now:new Date('2027-01-11T02:00:00Z')}),'ongoing');
 assert.equal(getTrainerMissionState(night,{now:new Date('2027-01-11T05:00:00Z')}),'past');
 assert.equal(getTrainerMissionState({...night,endDate:'2027-01-09'}),'unknown');
 assert.equal(getTrainerMissionState({...night,endDate:undefined}),'unknown');
});
