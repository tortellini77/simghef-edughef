import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergePedagogicalCandidates,
  summarizePreTests,
} from './trainerPreparationService.js';
test('candidate merge preserves registered homonyms and omits approved cancellations', () => {
  const people = mergePedagogicalCandidates(
    [
      {
        participants: [
          { firstName: 'Jean', lastName: 'Dupont', email: 'a@test' },
          { firstName: 'Jean', lastName: 'Dupont', email: 'b@test' },
          {
            firstName: 'Annulé',
            lastName: 'Test',
            cancellationStatus: 'approved',
          },
        ],
      },
    ],
    [],
  );
  assert.equal(people.length, 2);
});
test('pre-test scores are recalculated from compatible definitions and raw selections', () => {
  const candidates = [{ email: 'a@test' }, { email: 'b@test' }];
  const records = [
    {
      email: 'a@test',
      discipline: 'medical',
      pre_test_answers: {
        q: 'yes',
        completed: 'yes',
        knowledgeCorrectCount: '999',
      },
      pre_test_definition: {
        questions: [
          {
            id: 'q',
            kind: 'single_choice',
            required: true,
            evaluationMode: 'knowledge_check',
            prompt: 'Question',
            options: [{ value: 'yes' }, { value: 'no' }],
            correctOptionValue: 'yes',
          },
        ],
      },
    },
    {
      email: 'b@test',
      pre_test_answers: { completed: 'yes', scorePercent: '100' },
    },
  ];
  const summary = summarizePreTests(candidates, records);
  assert.equal(summary.knowledgePercent, 100);
  assert.equal(summary.completed, 1);
  assert.equal(summary.uninterpretable, 1);
  assert.deepEqual(summary.questions, [{ prompt: 'Question', percent: 100 }]);
});
test('unknown options and ambiguous records never yield a score', () => {
  assert.equal(
    summarizePreTests(
      [{ firstName: 'Jean', lastName: 'Dupont' }],
      [
        { first_name: 'Jean', last_name: 'Dupont' },
        { first_name: 'Jean', last_name: 'Dupont' },
      ],
    ).uninterpretable,
    1,
  );
});

test('candidate merge reconciles a duplicated registration by identity and email, preserving namesakes', () => {
  const participant = {
    firstName: 'Camille',
    lastName: 'Martin',
    email: 'camille@test',
  };
  assert.equal(
    mergePedagogicalCandidates(
      [
        {
          participants: [
            participant,
            participant,
            { ...participant, email: 'autre@test' },
          ],
        },
      ],
      [],
    ).length,
    2,
  );
});

test('an obsolete roster cannot reintroduce an approved cancellation',()=>{
 const participants=[{firstName:'Camille',lastName:'Martin',email:'a@test',cancellationStatus:'approved'},{firstName:'Camille',lastName:'Martin',email:'b@test'}];
 const result=mergePedagogicalCandidates([{participants}],[{first_name:'Camille',last_name:'Martin'}]);
 assert.equal(result.length,1);assert.equal(result[0].email,'b@test');
});
