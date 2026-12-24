# hebrew-dates

Reads Hebrew dates the way people write them and turns them into a day, a month and a year.

```js
import { parseHebrewDate } from 'hebrew-dates';

parseHebrewDate('ט״ו בשבט תשפ״ד'); // { day: 15, month: 'שבט', year: 784 }
```

No dependencies. Node 20 or later.
