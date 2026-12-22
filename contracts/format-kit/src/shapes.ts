// TRANSITION(1000, until 0.39): the shapes' language (0586) was format-kit's until it became Shapes' own, in its contract
// (`@kuraa-writer/shapes/contract`, M5). A component built before imports it by this name (Khaani 0.1.1, in the
// catalogue): the host and the page serve it still, the contract's one copy, and it is published no more
// (core/host/shared-modules.json). Named by its file, as format-kit does not depend on a component's package (Shapes
// depends on it: a cycle no build of the contracts has an order for); the builds take a shared module's file for the
// shared module. What such a component imports at run time, nothing added since.
export { appliesTo, checkShape, dateIn, guardRefuses, matchesOf, partTakes, readExpr, readShape, SHAPE_GUARDS, SHAPE_ID, SHAPE_VERSION_FIELD, shapePartName, starterBlocks, starterFields, versionWritten } from '../../../components/shapes/src/contract.js';
