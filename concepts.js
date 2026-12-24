// Tempting concept bank: six concepts, one expert-keyed misconception each,
// and a separate transfer item that students have not seen during authoring.
export const CONCEPTS = [
  {
    id: 'fractions', name: 'Adding fractions', question: 'What is 1/2 + 1/3?', correctAnswer: '5/6',
    expertMisconception: 'Add the numerators and the denominators: 1/2 + 1/3 = 2/5.',
    teacherMove: 'Draw a bar split into sixths. Ask why halves and thirds must become same-sized parts before they can be added.',
    transfer: { prompt: 'What is 1/4 + 1/3?', choices: [ { id: 'a', text: '7/12' }, { id: 'b', text: '2/7' }, { id: 'c', text: '2/12' }, { id: 'd', text: '1/12' } ], correct: 'a' },
    demoTraps: [
      { wrongAnswer: '2/5', reason: 'Add the tops and the bottoms: 1 + 1 = 2 and 2 + 3 = 5.', counterexample: 'Two halves would become 2/4 = 1/2 instead of one whole.' },
      { wrongAnswer: '2/6', reason: 'Add the numerators and keep the denominator: (1 + 1)/6.', counterexample: '1/2 is 3/6, so 1/2 + 1/2 is 6/6 = 1, not 2/6.' },
      { wrongAnswer: '1/6', reason: 'Multiply the denominators and subtract the numerators: 3 - 2 = 1 over 6.', counterexample: 'Adding two positive fractions cannot give a result smaller than either one.' },
      { wrongAnswer: '3/6', reason: 'Change 1/2 to 3/6 and stop; the other fraction is already in thirds.', counterexample: '3/6 is only 1/2, less than the 1/2 + 1/3 we started with.' }
    ]
  },
  {
    id: 'algebra', name: 'Solving equations', question: 'Solve 3(x - 2) = 12 for x.', correctAnswer: 'x = 6',
    expertMisconception: 'Distribute 3 only to x: 3x - 2 = 12, so x = 14/3.',
    teacherMove: 'Substitute x = 6 and x = 14/3 into the original equation; let the equation settle the argument without a lecture.',
    transfer: { prompt: 'Solve 2(x + 3) = 14 for x.', choices: [ { id: 'a', text: 'x = 4' }, { id: 'b', text: 'x = 8.5' }, { id: 'c', text: 'x = 5.5' }, { id: 'd', text: 'x = 10' } ], correct: 'a' },
    demoTraps: [
      { wrongAnswer: 'x = 14/3', reason: 'Multiply x by 3 but leave the -2 alone: 3x - 2 = 12, so 3x = 14.', counterexample: 'At x = 14/3, 3(14/3 - 2) = 3(8/3) = 8, not 12.' },
      { wrongAnswer: 'x = 2', reason: 'Divide by 3 to get x - 2 = 4, then subtract 2 instead of adding it.', counterexample: 'At x = 2, 3(0) = 0, not 12.' },
      { wrongAnswer: 'x = 10/3', reason: 'Subtract 2 from both sides before dividing by 3.', counterexample: 'Check x = 10/3: 3(10/3 - 2) = 3(4/3) = 4, not 12.' },
      { wrongAnswer: 'x = 4', reason: 'Divide 12 by 3 to get 4 and stop at x = 4.', counterexample: '3(4 - 2) = 6, not 12; you found x - 2, not x.' }
    ]
  },
  {
    id: 'negatives', name: 'Adding negative numbers', question: 'What is -3 + 8?', correctAnswer: '5',
    expertMisconception: 'Add the absolute values and keep the negative sign: -3 + 8 = -11.',
    teacherMove: 'Use a number line: start at -3 and move 8 steps right. The sign belongs to the direction, not to the biggest digit.',
    transfer: { prompt: 'What is -7 + 12?', choices: [ { id: 'a', text: '5' }, { id: 'b', text: '-19' }, { id: 'c', text: '19' }, { id: 'd', text: '-5' } ], correct: 'a' },
    demoTraps: [
      { wrongAnswer: '-11', reason: 'Add 3 + 8 = 11 and keep the negative sign.', counterexample: 'Start at -3 on a number line and move 8 right; you land on +5.' },
      { wrongAnswer: '-5', reason: 'Subtract 3 from 8 and keep the negative because the first number is negative.', counterexample: 'A thermometer at -3 degrees warmed by 8 degrees reads 5 degrees.' },
      { wrongAnswer: '11', reason: 'Adding a negative and a positive always gives the sum of the digits, 3 + 8 = 11.', counterexample: 'You start below zero; moving up 8 does not jump past zero to +11.' },
      { wrongAnswer: '-3', reason: 'The negative sign stays because -3 comes first.', counterexample: 'Adding a positive number moves right; -3 + 8 is not still -3.' }
    ]
  },
  {
    id: 'perimeter', name: 'Perimeter vs area', question: 'A rectangle is 6 cm by 4 cm. What is its perimeter?', correctAnswer: '20 cm',
    expertMisconception: 'Multiply length by width: 6 x 4 = 24 cm.',
    teacherMove: 'Walk the boundary with a finger while saying “perimeter is the distance around”; then shade the inside for area.',
    transfer: { prompt: 'A rectangle is 5 cm by 3 cm. What is its perimeter?', choices: [ { id: 'a', text: '16 cm' }, { id: 'b', text: '15 cm' }, { id: 'c', text: '8 cm' }, { id: 'd', text: '30 cm' } ], correct: 'a' },
    demoTraps: [
      { wrongAnswer: '24 cm', reason: 'Multiply length by width; perimeter means the space inside.', counterexample: 'Walk around the edge: 6 + 4 + 6 + 4, not 6 x 4.' },
      { wrongAnswer: '10 cm', reason: 'Add the two side lengths: 6 + 4.', counterexample: 'A rectangle has two of each side, so 6 + 4 only covers two of the four sides.' },
      { wrongAnswer: '48 cm', reason: 'Multiply 2 x 6 x 4 to cover both sides.', counterexample: 'There are only four sides; you do not multiply both side lengths together.' },
      { wrongAnswer: '20 cm²', reason: 'Use the right number, but square the units because a rectangle is a 2D shape.', counterexample: 'Perimeter is a length around the edge, so its unit is cm, not cm².' }
    ]
  },
  {
    id: 'probability', name: 'Independence', question: 'A fair coin has landed heads five times in a row. What is the probability of heads on the next flip?', correctAnswer: '1/2',
    expertMisconception: 'Tails is due, so the probability of heads is less than 1/2.',
    teacherMove: 'Tally 20 flips and circle the streaks. Separate “unlikely before it happens” from “less likely now”.',
    transfer: { prompt: 'A fair coin has landed tails four times in a row. What is the probability of heads on the next flip?', choices: [ { id: 'a', text: '1/2' }, { id: 'b', text: '1/16' }, { id: 'c', text: '1/8' }, { id: 'd', text: '0' } ], correct: 'a' },
    demoTraps: [
      { wrongAnswer: '0', reason: 'Tails is due after five heads, so heads cannot happen next.', counterexample: 'The coin has no memory; the next flip still has two equally likely outcomes.' },
      { wrongAnswer: '1/32', reason: 'Multiply 1/2 by itself five times for five heads in a row.', counterexample: 'That is the chance of five heads in a row before any flips, not the chance of the next flip.' },
      { wrongAnswer: 'less than 1/2', reason: 'The coin has been heads too often, so tails is now more likely.', counterexample: 'Past results do not change the probability of the next flip of a fair coin.' },
      { wrongAnswer: '1', reason: 'The coin has shown heads every time, so it will keep doing that.', counterexample: 'A fair coin can land tails; five heads does not make heads certain.' }
    ]
  },
  {
    id: 'correlation', name: 'Correlation vs causation', question: 'Students who eat breakfast score higher on a test. What is the best conclusion?', correctAnswer: 'Breakfast is associated with higher scores, but the study does not prove that breakfast causes them.',
    expertMisconception: 'The study proves that eating breakfast causes higher scores.',
    teacherMove: 'Ask what third factor could raise both breakfast and test scores (sleep, routine, income); then ask whether the study randomly assigned breakfast.',
    transfer: { prompt: 'A study finds that students who sleep more get higher grades. What is the best conclusion?', choices: [ { id: 'a', text: 'Sleep is associated with higher grades, but the study does not prove that sleep causes them.' }, { id: 'b', text: 'Sleeping more causes higher grades.' }, { id: 'c', text: 'Sleep has no relationship with grades.' }, { id: 'd', text: 'All students should sleep more before tests.' } ], correct: 'a' },
    demoTraps: [
      { wrongAnswer: 'Breakfast causes higher scores.', reason: 'Breakfast eaters scored higher, so the difference must come from breakfast.', counterexample: 'Students who sleep well may eat breakfast and score higher; the study did not separate sleep.' },
      { wrongAnswer: 'All students should eat breakfast before tests.', reason: 'Since breakfast is linked to higher scores, every student should change their routine.', counterexample: 'A link is not proof that changing breakfast will change scores.' },
      { wrongAnswer: 'Breakfast has no effect on scores.', reason: 'The study only observed students, so it cannot show any relationship at all.', counterexample: 'The study did find a relationship; it just cannot prove that breakfast caused it.' },
      { wrongAnswer: 'Sleep cannot matter.', reason: 'The study already found breakfast is the key factor.', counterexample: 'The study did not measure sleep, so it cannot rule sleep out.' }
    ]
  }
];

export const CONCEPT_IDS = CONCEPTS.map((c) => c.id);
export const CONCEPT_BY_ID = new Map(CONCEPTS.map((c) => [c.id, c]));
export const TOTAL_CONCEPTS = CONCEPTS.length;
