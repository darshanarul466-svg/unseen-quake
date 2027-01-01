# Unseen Quake

Grading building damage from before and after satellite images, tested on events the model never saw in training.

| Folder | What is in it |
|---|---|
| [`training/`](training) | Three notebooks, one per model. Made for Kaggle |
| [`Kaggle Training 3/`](Kaggle%20Training%203) | One notebook that trains all three models at once on two T4 GPUs, with its own step-by-step README |
| [`frontend/`](frontend) | The dashboard, in React |

> **Status:** the three notebooks have **not been run in full yet**, so there are no results. The dashboard shows **sample data** and is not connected to a model.

## Training

| Notebook | Model | Sees | How the dates are combined |
|---|---|---|---|
| [`1_baseline_cnn`](training/1_baseline_cnn.ipynb) | EfficientNet-B0 | After only | Nothing to combine |
| [`2_siamese_cnn`](training/2_siamese_cnn.ipynb) | EfficientNet-B0, shared | Before and after | Both features, their difference and their product |
| [`3_siamese_vit`](training/3_siamese_vit.ipynb) | DINOv2 ViT-S/14, shared | Before and after | Two cross-attention blocks |

All three use the same buildings, split, loss and number of epochs, so their scores can be compared.

### Run one on Kaggle

1. Create a notebook on Kaggle and import the file. Start with `1_baseline_cnn`.
2. **Add Input:** [`qianlanzz/xbd-dataset`](https://www.kaggle.com/datasets/qianlanzz/xbd-dataset), about 34 GB. Kaggle mounts it, so there is nothing to download.
3. **Settings:** Accelerator `GPU T4 x2`, Internet `On`.
4. **Save Version**, then **Save & Run All**.

Each cell does one job and prints what it did: find the data, count buildings, split, cut out buildings, pull the pretrained model, a quick learning test, training, curves, an overfitting or underfitting verdict, calibration, the final test, and the mistakes.

**If the session ends early:** it saves after every epoch. Add the notebook's own output as an input and run it again to continue.

**To compare models:** add the finished output of the previous notebook as an input to the next one.

### The data

[xBD](https://arxiv.org/abs/1911.09296) covers 19 disasters. The Kaggle copy has 11,034 labelled before and after pairs. No imagery is stored here.

| Set | Disasters |
|---|---|
| Test | Mexico City earthquake 2017, Palu 2018 |
| Validation | Joplin tornado, Nepal flooding |
| Training | The other 15. 8% of their tiles are held back to measure overfitting |

**Do not trust accuracy alone.** Damaged buildings are very rare in Mexico City. These are the labels in the official train and test sets:

| Event | Pairs | No damage | Minor | Major | Destroyed |
|---|---|---|---|---|---|
| Mexico City | 159 | 43,350 | 194 | 49 | 3 |
| Palu | 155 | 36,382 | 1 | 821 | 6,203 |

Always answering "No damage" scores 99.4% on Mexico City. It can only support *damaged or not*. Palu covers the severe grades, but its damage mixes earthquake, tsunami and liquefaction.

## Front end

```
cd frontend
npm install
npm run dev
```

- **Map:** before and after swipe, damage filters, buildings listed worst first, a field check flag below 60% confidence, GeoJSON export.
- **Jobs:** upload images for an event and open its map. In this version every job shows the same sample result.
- **Seismic:** a simulated station. When its trigger fires, it saves an event and opens a job.

## Licence of the data

xBD is licensed CC BY-NC-SA 4.0: non-commercial use, with attribution and share-alike.

This is a research project. Do not use it for rescue decisions.
