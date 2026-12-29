# Specs

How Energy Wrapped behaves, seen from outside. A change in behaviour starts here, then comes the test, then the code.

| File | About |
|------|-------|
| [cards.md](cards.md) (`WRAP-1` to `WRAP-6`, `WRAP-9` to `WRAP-13`) | The cards and how their numbers are found |
| [operation.md](operation.md) (`WRAP-7`, `WRAP-8`) | Loading the data, access and updates |

## Rules

- One requirement per behaviour: a number, a short sentence that states what holds, and the reason if it is not obvious.
- Every requirement has at least one `Test` or `By hand` line.
- Numbers are never reused. A dropped requirement is deleted, its number stays unused.
- How the code does it does not belong here.
