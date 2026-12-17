
import csv
from pathlib import Path
import matplotlib.pyplot as plt

POST_INVALIDATION_MISS = "Post-Invalidation Miss"

output = Path("docs/graphs")
output.mkdir(parents=True, exist_ok=True)

with open("docs/LAB2_PERFORMANCE.csv", encoding="utf-8-sig") as f:
    results = {
        row["Experiment"]: float(row["Average_ms"])
        for row in csv.DictReader(f)
    }


def create_chart(title, labels, values, filename):
    fig, ax = plt.subplots(figsize=(8, 5))

    bars = ax.bar(
        labels,
        values,
        color=["#2563eb", "#f59e0b"]
    )

    ax.set_title(title, fontsize=15, fontweight="bold")
    ax.set_ylabel("Average Latency (ms)")
    ax.set_ylim(0, max(values) * 1.25)
    ax.bar_label(bars, fmt="%.3f ms", padding=5)
    ax.grid(axis="y", alpha=0.25)
    ax.set_axisbelow(True)

    fig.tight_layout()
    fig.savefig(output / filename, dpi=300)
    plt.close(fig)

    print(f"Created: {output / filename}")


create_chart(
    "Average Query Latency",
    ["With Cache", "Without Cache"],
    [results["Query With Cache"],
     results["Query Without Cache"]],
    "query_latency.png"
)

create_chart(
    "Average Purchase Latency",
    ["With Cache", "Without Cache"],
    [results["Purchase With Cache"],
     results["Purchase Without Cache"]],
    "purchase_latency.png"
)

create_chart(
    "Simulated Cache Invalidation Performance",
    ["Invalidation Overhead", POST_INVALIDATION_MISS],
    [results["Invalidation Overhead"],
     results[POST_INVALIDATION_MISS]],
    "invalidation_latency.png"
)

create_chart(
    "Actual Inventory Update Latency",
    ["Cached Item", "Empty Cache"],
    [results["Update With Cached Item"],
     results["Update With Empty Cache"]],
    "update_latency.png"
)

create_chart(
    "Post-Invalidation Cache Miss Latency",
    ["Simulated Invalidation", "Actual Stock Update"],
    [results[POST_INVALIDATION_MISS],
     results["Actual Post-Invalidation Miss"]],
    "post_invalidation_latency.png"
)

print("All graphs generated successfully.")
