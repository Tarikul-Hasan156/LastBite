# Visual freshness

In Pickup & Review, the seller declares **Banana, Bitter Melon, Cucumber, Eggplant, Orange, Papaya, Pineapple or Tomato**. The model does not identify the species. Other produce and unrelated categories skip this step.

For the enabled workflow, **Continue to ML Report** saves the draft. **Check Cover Photo** assesses the stored image, which may differ from the original upload after re-encoding. Pending or failed checks do not unlock publication. Sellers can save and return, retry, or publish after reviewing a completed result, including a Rotten warning.

| Measure | Result |
| --- | ---: |
| Architecture | ResNet-18, frozen backbone |
| Dataset inventory | 14,160 images |
| Training | 6,411 images |
| Primary test | 462 images |
| Accuracy | 93.94% |
| Macro F1 | 93.90% |
| Balanced accuracy | 93.80% |
| Selected epoch | 9 |
| Rotten threshold | 0.5 |
| CPU decision agreement | 528/528 |

A rotten probability of 0.5 or higher yields Rotten; otherwise Fresh. The displayed score is the predicted class probability. The 528 comparisons check agreement with reference decisions, not ground-truth correctness. Neither measure establishes safety.

> Visual estimate only. This model cannot determine whether food is safe to eat.

[Private setup](installation.md) · [Processing pipeline](architecture.md#assessment-pipeline)

## Data and weights

Fouzia Risdin, Hafsha Salauddin, Tasniya aziza tufa and Md Jakir Hossain (2026). [AgriFreshNET Freshness and Shelf-Life Image Dataset, v1](https://data.mendeley.com/datasets/42m5tb7yv9/1), [DOI: 10.17632/42m5tb7yv9.1](https://doi.org/10.17632/42m5tb7yv9.1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). LastBite selected and preprocessed a subset for binary Fresh/Rotten classification, not shelf-life prediction. No endorsement is implied.

Processed archive SHA-256: 6607a48bf2817f9dfc8d4a1c32ce663c1d8308b4b1251e9bf65f074fcac53f11. Inventory counts describe the project copy. The [Torchvision code license](https://github.com/pytorch/vision#pre-trained-models) does not establish redistribution rights for the ImageNet backbone.

## Epoch 9 classification head

Only fc.weight (2 × 512) and fc.bias (2) are distributed as JSON, converted back to float32. The [official ResNet-18 IMAGENET1K_V1](https://docs.pytorch.org/vision/stable/models/generated/torchvision.models.resnet18.html) is downloaded directly from PyTorch. Review [Torchvision model terms](https://github.com/pytorch/vision#pre-trained-models) before use. No backbone or dataset redistribution grant is implied.

The installer combines the two tensors with the frozen backbone and zero batch counters using archive framing without tensor payloads. It checks the original full-file hash before loading. All 122 tensors matched; all 528 validation decisions agreed with saved predictions (maximum absolute probability difference below 0.000007). This is a reproduction check, not a new accuracy estimate.

[Setup instructions](https://github.com/Tarikul-Hasan156/LastBite/blob/main/docs/installation.md)
