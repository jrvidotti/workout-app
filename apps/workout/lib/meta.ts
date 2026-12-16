// Field builders and permissions shared by the workout DocTypes.
type Field = Record<string, any>;

// The owner of a record. Filled by mirrorUser (lib/owned.ts), never typed.
export const userField: Field = {
  fieldname: "user", fieldtype: "Link", label: "User", options: "User", readOnly: true, inListView: true,
};

// A Trainee sees and edits only their own records; System Manager sees everything. The phone app
// goes through portal services that use ignorePermissions and check the owner, so these rows are
// what the desk and the REST API go by.
export const ownedPermissions = [
  { role: "System Manager", read: true, write: true, create: true, delete: true, report: true, export: true },
  { role: "Trainee", create: true },
  { role: "Trainee", read: true, write: true, delete: true, ifOwner: true },
];
