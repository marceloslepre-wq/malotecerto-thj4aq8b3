/// <reference path="../pb_data/types.d.ts" />

// 0010 — Popula o campo username na tabela users
migrate(
  (app) => {
    const mapa = [
      { id: 's7wjtvli5nhcrii', username: 'dono' },
      { id: 'ey1dluu0i9jfhjs', username: 'marceloslepre' },
      { id: 'pi5bbu4wqwt41l2', username: 'larissa' },
      { id: 'syv5qxc76nrtujz', username: 'gilvan' },
      { id: 'oz1y5edgve1i6wf', username: 'beatriz' },
    ]

    for (const item of mapa) {
      try {
        app
          .db()
          .newQuery('UPDATE users SET username = {:username} WHERE id = {:id}')
          .bind({ username: item.username, id: item.id })
          .execute()
      } catch (err) {
        console.log('0010 update error ' + item.id + ': ' + err)
      }
    }
  },
  (app) => {
    // Reversão no-op
  },
)
