---
title: How the NPTEL Best 8 of 12 Assignments Rule Works
description: Understand how NPTEL counts the best 8 of 12, best 6 of 8, and best 3 of 4 assignments, missed weeks, Week 0, and resubmissions.
updated: 2026-12-30
sources:
  - title: NPTEL Recommendations for Credit Transfer (Pass Criteria)
    url: https://drive.google.com/open?id=1qW6zHLybZYfPo0T-rgnef5ZIdVXkWWtM
  - title: NPTEL FAQ
    url: https://nptel.ac.in/faq
  - title: NPTEL Semester Information and Timelines
    url: https://nptel.ac.in/semester
---

In a standard 12-week NPTEL course, only your 8 highest weekly assignment scores count toward your final grade. Your 4 lowest assignment scores, including any weeks you missed, are automatically dropped.

The same idea applies to shorter courses, with a smaller number of counted weeks.

## Best-of rules by course length

NPTEL's official credit transfer guide lists the standard rule for graded weekly assignments:

| Course duration | Total weekly assignments | Assignments counted | Weeks you can drop | Value of one 100/100 assignment |
| --------------- | ------------------------ | ------------------- | ------------------ | ------------------------------- |
| 4 weeks         | 4                        | Best 3              | 1                  | 8.33 out of 25                  |
| 8 weeks         | 8                        | Best 6              | 2                  | 4.17 out of 25                  |
| 12 weeks        | 12                       | Best 8              | 4                  | 3.125 out of 25                 |

Each weekly assignment is marked out of 100. NPTEL takes the average of the best counted assignments and multiplies that average by 0.25 to get your assignment score out of 25.

For a 12-week course:

```text
Assignment score (out of 25) = (Sum of best 8 assignment scores / 8) x 0.25
```

Because `100 / 8 x 0.25 = 3.125`, every 100% weekly assignment adds 3.125 marks to your final score out of 100.

## What happens if you miss assignments

Missing a few assignments does not stop you from writing the proctored exam, and it may not hurt your score at all if you stay within the drop buffer:

- **Miss 1 to 4 weeks in a 12-week course:** Your 8 submitted assignments become your best 8. If those 8 average 80%, you still get `80 x 0.25 = 20 / 25`.
- **Miss 5 weeks in a 12-week course:** You only have 7 scores, so NPTEL counts one 0 in the best 8. Even if you score 100 in all 7 submitted weeks, your average is `700 / 8 = 87.5`, which gives `21.88 / 25`.
- **Submit only 3 weeks in a 12-week course:** Your maximum possible sum is `300`, so the average across 8 assignments is `37.5`, which gives `9.38 / 25`. Because that is below 10 out of 25, you cannot pass the assignment criterion.

In short, in a standard 12-week course, you need at least 4 submitted assignments with strong scores (averaging at least 80% across those 4, for a sum of 320 out of 800) just to reach the minimum 10 out of 25.

## Week 0 and self-assessment assignments

Many courses release a **Week 0** assignment or ungraded practice quizzes. NPTEL's FAQ notes that self-assessment assignments typically do not carry marks toward the final score. They exist so you can check whether you have the basic background for the course.

Do not count Week 0 as one of your 8 graded assignments unless your course announcement page explicitly says it is graded.

## Submitting more than once before the deadline

According to NPTEL's guidelines, weekly assignments usually stay open for 7 to 10 days. For most objective assignments, you can submit more than once before the due date, and NPTEL evaluates your **final submission**. Once the deadline passes, your score appears in the **Progress** tab on SWAYAM.

Always submit using the same email ID you use to enrol in the course and register for the exam. NPTEL states in its semester guidelines that assignments submitted from a different email ID are not counted toward your certificate.

## Check your own course rules

Some courses include programming assignments, subjective assignments, or quizzes with different weights. Check the **Course Page** and **Announcement** tab on SWAYAM for your course's exact assignment rule, especially for coding courses like [Programming in Modern C++](/courses/106105234) or [Introduction to Database Systems](/courses/106106220). If your assignment score is already low, see [what to do after a low NPTEL assignment score](/guides/low-assignment-score).
