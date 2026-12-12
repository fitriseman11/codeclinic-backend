const groups = [
  {
    moduleId: 1, firstId: 149, prefix: "PDF-SYN-A-", language: "Python",
    exercises: [
      {
        prompt: "Complete the branch that runs when the marks are below 50.",
        lines: [
          "def check_grade(marks):",
          "    if marks >= 50:",
          "        status = 'Pass'",
          "    {{line}}",
          "        status = 'Fail'",
          "    return status",
        ],
        answers: [
          "else:",
        ],
        explanation: "The else branch pairs with the if at the same indentation level.",
      },
      {
        prompt: "Read one input and convert it to an integer named number. Close the function calls correctly.",
        lines: [
          "{{line}}",
          "if number % 2 == 0:",
          "    print('Even')",
        ],
        answers: [
          "number = int(input('Enter a number: '))",
          "number = int(input('Enter a number:'))",
          "number = int(input())",
        ],
        explanation: "One closing parenthesis ends input(), and a second closes int().",
      },
      {
        prompt: "Complete the print statement. It should display The price of Book is RM12.50.",
        lines: [
          "item = 'Book'",
          "price = 12.50",
          "{{line}}",
        ],
        answers: [
          "print(f'The price of {item} is RM{price:.2f}')",
          "print(f\"The price of {item} is RM{price:.2f}\")",
        ],
        explanation: "Both values are interpolated inside braces. The .2f format shows the price to two decimal places.",
      },
      {
        prompt: "Add an indented print statement for the else branch. Print Only x is true.",
        lines: [
          "x = 10",
          "y = 12",
          "if x > 5:",
          "    if y > 15:",
          "        print('Both are true')",
          "    else:",
          "        {{line}}",
        ],
        answers: [
          "print('Only x is true')",
        ],
        explanation: "The statement is inside the else block, so it runs when x is greater than 5 and y is not greater than 15.",
      },
      {
        prompt: "Write the if statement that requires both a and b to be greater than zero.",
        lines: [
          "a = 2",
          "b = 5",
          "{{line}}",
          "    print('Both positive')",
        ],
        answers: [
          "if a > 0 and b > 0:",
          "if b > 0 and a > 0:",
          "if (a > 0) and (b > 0):",
        ],
        explanation: "Python uses and for a conjunction. A colon begins the body of the if statement.",
      },
      {
        prompt: "Write the function header for calculate. Keep a and c required and b optional with a default of 5.",
        lines: [
          "{{line}}",
          "    return a + b + c",
        ],
        answers: [
          "def calculate(a, c, b=5):",
        ],
        explanation: "Required positional parameters must precede a positional parameter with a default.",
      },
      {
        prompt: "Assign the exact sentence She said, \"I love learning ASK.\" to message.",
        lines: [
          "{{line}}",
          "print(message)",
        ],
        answers: [
          "message = 'She said, \"I love learning ASK.\"'",
          "message = \"She said, \\\"I love learning ASK.\\\"\"",
        ],
        explanation: "Use a different quote type around the string or escape the inner double quotes.",
      },
      {
        prompt: "Add the statement that increments count by one on every iteration. The loop should print 1 through 5.",
        lines: [
          "count = 1",
          "while count <= 5:",
          "    print(count)",
          "    {{line}}",
        ],
        answers: [
          "count += 1",
          "count = count + 1",
          "count = 1 + count",
        ],
        explanation: "Incrementing count gives each successive integer and allows the loop condition to become false.",
      },
      {
        prompt: "Store the sum of a and b in a variable called total. The left side of the assignment must be a variable.",
        lines: [
          "a = 12",
          "b = 18",
          "{{line}}",
          "print(total)",
        ],
        answers: [
          "total = a + b",
          "total = b + a",
        ],
        explanation: "A variable can receive an assigned value. The expression a + b computes the value on the right.",
      },
      {
        prompt: "Complete the elif header so it handles marks strictly greater than 80.",
        lines: [
          "test_marks = [70, 80, 90]",
          "for m in test_marks:",
          "    if m == 80:",
          "        pass",
          "    {{line}}",
          "        print(m)",
        ],
        answers: [
          "elif m > 80:",
          "elif 80 < m:",
        ],
        explanation: "An elif needs a condition followed by a colon. The greater-than condition selects 90 in this example.",
      },
    ],
  },
  {
    moduleId: 2, firstId: 179, prefix: "PDF-LOG-A-", language: "Python",
    exercises: [
      {
        prompt: "Initialize min_val with the first item in the list before searching for the minimum.",
        lines: [
          "numbers = [45, 12, 89, 7, 34]",
          "{{line}}",
          "for n in numbers:",
          "    if n < min_val:",
          "        min_val = n",
          "print(min_val)",
        ],
        answers: [
          "min_val = numbers[0]",
        ],
        explanation: "Starting with an actual item lets the comparison find the minimum even when every number is positive.",
      },
      {
        prompt: "Write the if statement that compares the two strings without distinguishing uppercase and lowercase.",
        lines: [
          "word = 'Madam'",
          "reversed_word = word[::-1]",
          "{{line}}",
          "    print('Palindrome')",
          "else:",
          "    print('Not a palindrome')",
        ],
        answers: [
          "if word.lower() == reversed_word.lower():",
          "if word.casefold() == reversed_word.casefold():",
          "if reversed_word.lower() == word.lower():",
        ],
        explanation: "Normalizing both strings makes Madam and its reverse comparable regardless of case.",
      },
      {
        prompt: "Complete the fee for stays longer than two hours. The first two hours cost RM3.00 total; each later hour costs RM1.50.",
        lines: [
          "hours = 5",
          "if hours <= 2:",
          "    fee = 3.00",
          "else:",
          "    {{line}}",
          "print(fee)",
        ],
        answers: [
          "fee = 3.00 + (hours - 2) * 1.50",
          "fee = 3 + (hours - 2) * 1.5",
          "fee = 3.0 + (hours - 2) * 1.5",
          "fee = (hours - 2) * 1.5 + 3",
        ],
        explanation: "Subtract the two hours covered by the flat rate before applying the extra rate.",
      },
      {
        prompt: "Write the inner for loop header so row r prints exactly r stars. Use col as the loop variable.",
        lines: [
          "for row in range(1, 4):",
          "    {{line}}",
          "        print('*', end='')",
          "    print()",
        ],
        answers: [
          "for col in range(row):",
          "for col in range(1, row + 1):",
          "for col in range(0, row):",
        ],
        explanation: "The inner loop needs row iterations. An exclusive upper bound of row + 1 gives row iterations when starting at 1.",
      },
      {
        prompt: "Return the average of the present students. A zero score indicates absence.",
        lines: [
          "def present_average(scores):",
          "    present = [score for score in scores if score > 0]",
          "    if not present:",
          "        return 0",
          "    {{line}}",
          "print(present_average([80, 0, 100]))",
        ],
        answers: [
          "return sum(present) / len(present)",
          "return (sum(present) / len(present))",
        ],
        explanation: "Both the sum and the divisor use the filtered list, so absent students do not lower the average.",
      },
      {
        prompt: "Write the full leap-year condition. A year must be divisible by 4, except that century years must also be divisible by 400.",
        lines: [
          "year = 1900",
          "{{line}}",
          "    print('Leap Year')",
          "else:",
          "    print('Not a Leap Year')",
        ],
        answers: [
          "if year % 400 == 0 or (year % 4 == 0 and year % 100 != 0):",
          "if (year % 4 == 0 and year % 100 != 0) or year % 400 == 0:",
          "if year % 4 == 0 and (year % 100 != 0 or year % 400 == 0):",
          "if year % 400 == 0 or year % 4 == 0 and year % 100 != 0:",
        ],
        explanation: "Years such as 1900 are excluded by the century rule, while years divisible by 400 still qualify.",
      },
      {
        prompt: "Write a for loop that reads a copy of numbers while the original list is being modified. Use n as the loop variable.",
        lines: [
          "numbers = [2, 4, 6, 7]",
          "{{line}}",
          "    if n % 2 == 0:",
          "        numbers.remove(n)",
          "print(numbers)",
        ],
        answers: [
          "for n in numbers.copy():",
          "for n in numbers[:]:",
          "for n in list(numbers):",
          "for n in tuple(numbers):",
        ],
        explanation: "Iterating over a separate copy prevents removals from shifting the list being traversed.",
      },
      {
        prompt: "Write the condition that prints Not found! once, after the search, only when found is false.",
        lines: [
          "items = [10, 25, 30, 45, 50]",
          "target = 30",
          "found = False",
          "for item in items:",
          "    if item == target:",
          "        found = True",
          "        print('Found!')",
          "        break",
          "{{line}}",
          "    print('Not found!')",
        ],
        answers: [
          "if not found:",
          "if found == False:",
          "if found is False:",
          "if False == found:",
        ],
        explanation: "The flag records whether any item matched. Check it after the loop to avoid printing a separate result for each item.",
      },
      {
        prompt: "Initialize result so the factorial function can multiply by each integer from 1 to n.",
        lines: [
          "def factorial(n):",
          "    {{line}}",
          "    for i in range(1, n + 1):",
          "        result = result * i",
          "    return result",
        ],
        answers: [
          "result = 1",
        ],
        explanation: "One is the multiplication identity. Starting at zero would keep every product at zero.",
      },
      {
        prompt: "Write the assignment to f using F = (9 / 5) × C + 32. Use the / operator for ordinary division.",
        lines: [
          "c = 100",
          "{{line}}",
          "print(f)",
        ],
        answers: [
          "f = 9 / 5 * c + 32",
          "f = (9 / 5) * c + 32",
          "f = c * 9 / 5 + 32",
          "f = c * (9 / 5) + 32",
          "f = 9 * c / 5 + 32",
        ],
        explanation: "Ordinary division keeps the 1.8 conversion factor, so 100 °C becomes 212 °F.",
      },
    ],
  },
  {
    moduleId: 3, firstId: 209, prefix: "PDF-PSE-A-", language: "Pseudocode",
    exercises: [
      {
        prompt: "Initialize max_num to the first input number. The remaining numbers might all be negative.",
        lines: [
          "START",
          "INPUT number",
          "{{line}}",
          "FOR i = 2 TO 4",
          "    INPUT candidate",
          "    IF candidate > max_num THEN",
          "        SET max_num = candidate",
          "    END IF",
          "END FOR",
          "DISPLAY max_num",
          "END",
        ],
        answers: [
          "SET max_num = number",
          "max_num = number",
        ],
        explanation: "Starting with the first input keeps the initial maximum within the data, even when every value is negative.",
      },
      {
        prompt: "Write the comparison that makes Bubble Sort arrange A in ascending order.",
        lines: [
          "START",
          "FOR i = 0 TO n - 2",
          "    FOR j = 0 TO n - 2",
          "        {{line}}",
          "            SWAP A[j] WITH A[j + 1]",
          "        END IF",
          "    END FOR",
          "END FOR",
          "END",
        ],
        answers: [
          "IF A[j] > A[j + 1] THEN",
          "IF A[j + 1] < A[j] THEN",
        ],
        explanation: "Swap only when the left item is larger than the right item. This moves larger values toward the end.",
      },
      {
        prompt: "Complete the update when S[mid] is smaller than target. The list S is sorted from smallest to largest.",
        lines: [
          "WHILE low <= high",
          "    SET mid = (low + high) DIV 2",
          "    IF S[mid] = target THEN",
          "        DISPLAY mid",
          "        STOP",
          "    ELSE IF S[mid] < target THEN",
          "        {{line}}",
          "    ELSE",
          "        SET high = mid - 1",
          "    END IF",
          "END WHILE",
        ],
        answers: [
          "SET low = mid + 1",
          "low = mid + 1",
          "SET low = 1 + mid",
          "low = 1 + mid",
        ],
        explanation: "All remaining candidates are to the right of mid, so increase low to the next index.",
      },
      {
        prompt: "Calculate the full electricity bill above 100 units. The first 100 units cost RM0.20 each, and extra units cost RM0.30 each.",
        lines: [
          "INPUT units",
          "IF units <= 100 THEN",
          "    SET bill = units * 0.20",
          "ELSE",
          "    {{line}}",
          "END IF",
          "DISPLAY bill",
        ],
        answers: [
          "SET bill = (100 * 0.20) + (units - 100) * 0.30",
          "bill = (100 * 0.20) + (units - 100) * 0.30",
          "SET bill = 100 * 0.20 + (units - 100) * 0.30",
          "bill = 100 * 0.20 + (units - 100) * 0.30",
          "SET bill = 20 + (units - 100) * 0.3",
          "bill = 20 + (units - 100) * 0.3",
        ],
        explanation: "Charge the higher rate only on the units remaining after the first 100.",
      },
      {
        prompt: "Complete the condition that identifies i as a divisor of N. Use MOD to test the remainder.",
        lines: [
          "SET is_prime = TRUE",
          "FOR i = 2 TO N - 1",
          "    {{line}}",
          "        SET is_prime = FALSE",
          "    END IF",
          "END FOR",
          "DISPLAY is_prime",
        ],
        answers: [
          "IF N MOD i = 0 THEN",
          "IF N MOD i == 0 THEN",
          "IF (N MOD i) = 0 THEN",
          "IF (N MOD i) == 0 THEN",
        ],
        explanation: "A remainder of zero means i divides N. Once is_prime becomes false, no later iteration should reset it.",
      },
      {
        prompt: "Complete the condition that guards the average so division only happens when there is at least one mark.",
        lines: [
          "SET total = 0",
          "SET count = 0",
          "INPUT mark",
          "WHILE mark != -1",
          "    SET total = total + mark",
          "    SET count = count + 1",
          "    INPUT mark",
          "END WHILE",
          "{{line}}",
          "    DISPLAY total / count",
          "ELSE",
          "    DISPLAY 'No marks entered'",
          "END IF",
        ],
        answers: [
          "IF count > 0 THEN",
          "IF count >= 1 THEN",
          "IF count != 0 THEN",
          "IF count <> 0 THEN",
        ],
        explanation: "The count remains zero when the sentinel is entered first. Testing the count before dividing avoids division by zero.",
      },
      {
        prompt: "Before replacing b with c, move the previous value of b into a for the next Fibonacci iteration.",
        lines: [
          "SET a = 0",
          "SET b = 1",
          "DISPLAY a, b",
          "FOR i = 3 TO N",
          "    SET c = a + b",
          "    DISPLAY c",
          "    {{line}}",
          "    SET b = c",
          "END FOR",
        ],
        answers: [
          "SET a = b",
          "a = b",
        ],
        explanation: "Store the old b in a before b is overwritten. The next iteration then uses the proper two preceding values.",
      },
      {
        prompt: "Remove the last digit of num by integer division. Use DIV.",
        lines: [
          "SET total = 0",
          "WHILE num > 0",
          "    SET digit = num MOD 10",
          "    SET total = total + digit",
          "    {{line}}",
          "END WHILE",
          "DISPLAY total",
        ],
        answers: [
          "SET num = num DIV 10",
          "num = num DIV 10",
        ],
        explanation: "Integer division by 10 drops the last digit, making num smaller until it reaches zero.",
      },
      {
        prompt: "Write the eligibility condition. Income must be at least RM3,000 and the applicant must not be blacklisted.",
        lines: [
          "INPUT income, blacklisted",
          "{{line}}",
          "    DISPLAY 'Eligible'",
          "ELSE",
          "    DISPLAY 'Not eligible'",
          "END IF",
        ],
        answers: [
          "IF income >= 3000 AND blacklisted = FALSE THEN",
          "IF income >= 3000 AND blacklisted == FALSE THEN",
          "IF income >= 3000 AND NOT blacklisted THEN",
          "IF NOT blacklisted AND income >= 3000 THEN",
        ],
        explanation: "AND means both requirements must hold. A blacklisted applicant fails the second requirement regardless of income.",
      },
      {
        prompt: "After swapping the two items, move end_idx one step toward the start of the array.",
        lines: [
          "SET start_idx = 0",
          "SET end_idx = n - 1",
          "WHILE start_idx < end_idx",
          "    SWAP T[start_idx] WITH T[end_idx]",
          "    SET start_idx = start_idx + 1",
          "    {{line}}",
          "END WHILE",
        ],
        answers: [
          "SET end_idx = end_idx - 1",
          "end_idx = end_idx - 1",
        ],
        explanation: "Decreasing end_idx moves the right pointer inward and keeps each upcoming index inside the array.",
      },
    ],
  },
];

const tasks = new Map();
for (const { moduleId, firstId, prefix, language, exercises } of groups) {
  for (const [index, exercise] of exercises.entries()) {
    const lineIndex = exercise.lines.findIndex((line) => line.includes("{{line}}"));
    tasks.set(firstId + index, {
      ...exercise, moduleId, language, lineIndex,
      questionCode: prefix + String(index + 1).padStart(2, "0"),
    });
  }
}

function codingTaskFor(id, question, key) {
  const task = tasks.get(id);
  if (!task || question.difficulty !== "Advanced" ||
      task.moduleId !== question.module_id || task.questionCode !== question.question_code) {
    return null;
  }
  const reviewed = key?.coding_task;
  if (reviewed) {
    return {
      ...reviewed,
      prompt: question.prompt,
      explanation: key.explanation,
      lineIndex: reviewed.lines.findIndex((line) => line.includes("{{line}}")),
    };
  }
  return (question.revision ?? 0) === 0 ? task : null;
}

function publicCodingTask(task) {
  return { language: task.language, prompt: task.prompt, lines: task.lines, line_index: task.lineIndex };
}

function codeTokens(code, language) {
  const tokens = code.match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[a-zA-Z_][a-zA-Z_0-9]*|[0-9]+(?:\.[0-9]+)?|==|!=|<=|>=|\+=|<>|\S/g) ?? [];
  return tokens.map((token) => {
    if (/^("[^"\\]*"|'[^'\\]*')$/.test(token)) return JSON.stringify(token.slice(1, -1));
    if (language === "Pseudocode" && /^[a-zA-Z_]/.test(token)) return token.toLowerCase();
    if (/^[0-9]+\.[0-9]+$/.test(token)) return token.replace(/0+$/, "").replace(/\.$/, ".0");
    return token;
  });
}

function matchesCodingAnswer(task, answer) {
  const submitted = JSON.stringify(codeTokens(answer, task.language));
  return task.answers.some((expected) => JSON.stringify(codeTokens(expected, task.language)) === submitted);
}

module.exports = { codingTaskFor, publicCodingTask, matchesCodingAnswer };
