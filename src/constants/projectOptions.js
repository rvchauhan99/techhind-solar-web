/** Which items of the project's BOM a Project Option keeps (master field `item_rule`). */
export const PROJECT_OPTION_ITEM_RULES = [
  { value: "all", label: "All items" },
  { value: "only", label: "Only the selected item types" },
  { value: "remove", label: "Remove the selected item types" },
];

export const itemRuleLabel = (value) => PROJECT_OPTION_ITEM_RULES.find((o) => o.value === value)?.label ?? value;
