---
title: Notes kept on the laboratory's Windows machine
author: R. Okafor
...

# Calibration log {#calibration}

Every line of this file ends with a carriage return and a line feed, as
Notepad saves it. The balance drifts by about $0.2$ mg over a day
[@okafor2021, p. 4]; see the [procedure](procedures/balance.md "The procedure")
and ![the drift curve](images/drift.png){width=60%}.

::: {.note}
Zero the balance before *each* series.

- with the doors closed
- after ten minutes of warming up
:::

1. Weigh the reference mass.
2. Record the reading\
   and the room temperature.

```python
def drift(readings):
    return max(readings) - min(readings)


```

$$
\Delta m = m_{17:00} - m_{09:00}
$$

| Day | Drift (mg) |
|-----|-----------:|
| Mon | 0.21       |
| Tue | 0.19       |

Table: Drift over two days.

+---------+-----------+
| Mass    | Class     |
+=========+===========+
| 100 g   | E2        |
+---------+-----------+

Tare
:   The weight of the empty vessel.

Drift
:   The change of a reading over time,
    with nothing on the pan.

> Checked by the second reader.[^1]

[^1]: On the following Monday.
