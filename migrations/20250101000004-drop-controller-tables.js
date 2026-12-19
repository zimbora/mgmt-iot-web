'use strict';

/**
 * Sequelize migration to drop the deprecated `logs_controller` and
 * `controller` tables. Nothing in the application reads or writes them.
 * This migration is destructive and cannot be reverted.
 *
 * Run with the sequelize-cli, e.g.:
 *   npx sequelize-cli db:migrate
 */
const TABLES = ['logs_controller', 'controller', 'controllers'];

module.exports = {
  up: async (queryInterface) => {
    const existing = (await queryInterface.showAllTables()).map((t) =>
      String(typeof t === 'object' ? t.tableName : t).toLowerCase()
    );

    // logs table first, in case it references its parent table
    for (const name of TABLES) {
      if (existing.includes(name)) {
        await queryInterface.dropTable(name);
      }
    }
  },

  down: async () => {
    throw new Error('Irreversible migration: dropped tables cannot be restored');
  }
};
