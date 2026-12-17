export const WAREHOUSE_MANAGER_CAPABILITIES = [
    { key: "can_po_inward", label: "PO Inward" },
    { key: "can_delivery", label: "Delivery" },
    { key: "can_b2b_ship", label: "B2B Ship" },
    { key: "can_b2b_return", label: "B2B Returns" },
    { key: "can_installation_approve", label: "Installation Approve" },
    { key: "can_assign_fabricator_installer", label: "Assign Fabricator & Installer" },
];

export const defaultWarehouseManagerCapabilities = () =>
    WAREHOUSE_MANAGER_CAPABILITIES.reduce((acc, { key }) => {
        acc[key] = true;
        return acc;
    }, {});

export const pickWarehouseManagerCapabilities = (source = {}) =>
    WAREHOUSE_MANAGER_CAPABILITIES.reduce((acc, { key }) => {
        acc[key] = source?.[key] !== false;
        return acc;
    }, {});

/** Installation managers start with no access; only explicit `true` grants a capability. */
export const defaultInstallationManagerCapabilities = () =>
    WAREHOUSE_MANAGER_CAPABILITIES.reduce((acc, { key }) => {
        acc[key] = false;
        return acc;
    }, {});

export const pickInstallationManagerCapabilities = (source = {}) =>
    WAREHOUSE_MANAGER_CAPABILITIES.reduce((acc, { key }) => {
        acc[key] = source?.[key] === true;
        return acc;
    }, {});
