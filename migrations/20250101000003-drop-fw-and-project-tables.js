'use strict';

/**
 * Sequelize migration to drop the deprecated firmware and project tables
 * (`logs_fw`, `fw`, `logs_freeRTOS2`, `freeRTOS2`) and the `project_table`
 * and `logs_table` columns from `projects`.
 *
 * Everything these tables held is now described by `sensors` / `logs_sensor`.
 * This migration is destructive and cannot be reverted.
 *
 * Run with the sequelize-cli, e.g.:
 *   npx sequelize-cli db:migrate
 */
const TABLES = ['logs_fw', 'fw', 'logs_freeRTOS2', 'freeRTOS2'];
const PROJECT_COLUMNS = ['project_table', 'logs_table'];

module.exports = {
  up: async (queryInterface) => {
    const existing = (await queryInterface.showAllTables()).map((t) =>
      String(typeof t === 'object' ? t.tableName : t).toLowerCase()
    );

    // logs tables first, in case they reference their parent tables
    for (const name of TABLES) {
      if (existing.includes(name.toLowerCase())) {
        await queryInterface.dropTable(name);
      }
    }

    if (existing.includes('projects')) {
      const columns = await queryInterface.describeTable('projects');
      for (const column of PROJECT_COLUMNS) {
        if (columns[column]) {
          await queryInterface.removeColumn('projects', column);
        }
      }
    }
  },

  down: async () => {
    throw new Error('Irreversible migration: dropped tables and columns cannot be restored');
  }
};
