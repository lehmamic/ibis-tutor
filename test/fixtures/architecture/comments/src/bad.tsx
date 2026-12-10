// Adds two numbers.
/** The sum of a and b. */
export const add = (a: number, b: number) => a + b; // add them

export const Total = ({ a, b }: { a: number; b: number }) => {
  const total = /* the total */ add(a, b);
  return (
    // Why: a why comment,
    // may go on over several lines

    // but a gap ends it
    <p>
      {/* the label */}
      <b>x</b>{/* after a closing tag */}
      {total}
    </p>
  );
};

// Why: a why comment
// may go on for one line
// and for a second one
// but not for a third
export const double = (a: number) => a * 2;
