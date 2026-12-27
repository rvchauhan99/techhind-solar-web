"use client";

import { Grid, Typography } from "@mui/material";
import AutocompleteField from "@/components/common/AutocompleteField";
import { formatPriceEffect } from "./bomSubstituteUtils";
import { getSelectedOption, isLineSwapped } from "./bomSubstituteSelection";

const optionLabel = (o) => {
    if (!o) return "";
    const make = o.product_make_name ? ` (${o.product_make_name})` : "";
    return `${o.product_name}${make} · ${o.is_main ? "standard item" : formatPriceEffect(o.price_effect)}`;
};

/** Item choice (standard item or a substitute) for the BOM lines of one technical section. */
export default function SubstituteSelector({ lines, onSelect, disabled }) {
    if (!lines.length) return null;
    return (
        <Grid container spacing={0.5} sx={{ mb: 1 }}>
            {lines.map((line) => {
                const main = line.options.find((o) => o.is_main);
                return (
                    <Grid item size={{ xs: 12, md: 6 }} key={`${line.bom_line_index}-${line.original_product_id}`}>
                        <AutocompleteField
                            fullWidth
                            name={`substitute_${line.original_product_id}`}
                            label="Select Item"
                            options={line.options}
                            getOptionLabel={optionLabel}
                            value={getSelectedOption(line)}
                            // Clearing the field goes back to the standard item.
                            onChange={(e, option) => onSelect(line, option?.id ?? line.original_product_id)}
                            disabled={disabled}
                            usePortal
                        />
                        {isLineSwapped(line) && main && (
                            <Typography variant="caption" color="text.secondary">
                                Used in place of {main.product_name}
                            </Typography>
                        )}
                    </Grid>
                );
            })}
        </Grid>
    );
}
