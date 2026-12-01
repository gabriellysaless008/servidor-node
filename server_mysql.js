const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcrypt');


const app = express();
const port = 3000;

// Use o cors
app.use(cors());

// Middleware para o Express enternder JSON no corpo da requisição (req.body)
app.use(express.json());


// 1. Configura a conexão com o MySQL
const connection = mysql.createConnection({
  host: 'localhost',
  user: 'root',
    password: '',
    database: 'vestshop_supa'
});

// Conecta ao banco de dados
connection.connect((err) => {
  if (err) {
    console.error('Erro ao conectar ao MySQL: ', err.stack);
    return;
  }

  console.log('Conectado ao MySQL com sucesso!');


const criarTabelaUsuarios = `
    CREATE TABLE IF NOT EXISTS usuarios (
        id_usuario INT AUTO_INCREMENT PRIMARY KEY,
        nome VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        senha VARCHAR(255) NOT NULL,
        data_nascimento DATE,
        participa_programa_fidelidade TINYINT(1) DEFAULT 0,
        onboarding_concluido BOOLEAN DEFAULT FALSE,
        tipo_perfil VARCHAR(50)
    )
`;

connection.query(criarTabelaUsuarios, (err) => {
    if (err) {
        console.error("Erro ao criar tabela usuarios:", err);
        return;
    }

    console.log("Tabela usuarios criada ou já existente!");
});


  // Cria a tabela 'notificacao_sistema' caso ela não exista
  const createNotificacaoTableQuery = `
    CREATE TABLE IF NOT EXISTS notificacao_sistema(
      id_notificacao INT AUTO_INCREMENT PRIMARY KEY,
      id_usuario INT NOT NULL,
      tipo_notificacao VARCHAR(50) NOT NULL,
      titulo VARCHAR(150) NOT NULL,
      mensagem TEXT NOT NULL,
      canal VARCHAR(20),
      status VARCHAR(50) NOT NULL,
      opt_out_respeitado BOOLEAN,
      data_envio TIMESTAMP
    )`;

  connection.query(createNotificacaoTableQuery, (err) => {
    if (err) {
      console.error('Erro ao criar tabela notificacao_sistema: ', err.stack);
      return;
    }
  });

});


 // Cadastrar usuário
app.post('/cadastro', (req, res) => {
    console.log("Chegou no cadastro");
    const {
        nome,
        email,
        data_nascimento,
        senha,
        confirmaSenha,
        participa_programa_fidelidade
    } = req.body;

    // Validar campos obrigatórios
    if (!nome || !email || !data_nascimento || !senha) {
        return res.status(400).json({
            erro: 'Preencha todos os campos obrigatórios.'
        });
    }

    // Conferir as senhas
    if (confirmaSenha !== undefined && senha !== confirmaSenha) {
        return res.status(400).json({
            erro: 'As senhas não coincidem.'
        });
    }

    // Converter DD/MM/AAAA para AAAA-MM-DD
    const partesData = data_nascimento.split('/');

    if (partesData.length !== 3) {
        return res.status(400).json({
            erro: 'Data de nascimento inválida.'
        });
    }

    const [dia, mes, ano] = partesData;

    const data = new Date(
        Number(ano),
        Number(mes) - 1,
        Number(dia)
    );

    if (
        data.getFullYear() !== Number(ano) ||
        data.getMonth() !== Number(mes) - 1 ||
        data.getDate() !== Number(dia)
    ) {
        return res.status(400).json({
            erro: 'Data de nascimento inválida.'
        });
    }

    const dataFormatada = `${ano}-${mes}-${dia}`;

    // Criptografar senha
    bcrypt.hash(senha, 10, (err, hash) => {
        if (err) {
            console.error(err);
            return res.status(500).json({
                erro: 'Erro ao criptografar senha.'
            });
        }

        const insertQuery = `
            INSERT INTO usuarios
            (nome, email, senha, data_nascimento,
             participa_programa_fidelidade)
            VALUES (?, ?, ?, ?, ?)
        `;

        connection.query(
            insertQuery,
            [
                nome.trim(),
                email.trim(),
                hash,
                dataFormatada,
                participa_programa_fidelidade ? 1 : 0
            ],
            (err, results) => {
                if (err) {
                    console.error('Erro no cadastro:', err);

                    if (err.code === 'ER_DUP_ENTRY') {
                        return res.status(409).json({
                            erro: 'Este e-mail já está cadastrado.'
                        });
                    }

                    return res.status(500).json({
                        erro: 'Erro ao cadastrar usuário.'
                    });
                }

                return res.status(201).json({
                    mensagem: 'Usuário cadastrado com sucesso!',
                    id_usuario: results.insertId
                });
            }
        );
    });
});


// Cadastrar notificacao
app.post('/notificacoes', (req, res) => {
  const { id_usuario, tipo_notificacao, titulo, mensagem, canal, status, opt_out_respeitado, data_envio } = req.body;

  if (!id_usuario || !tipo_notificacao || !titulo || !mensagem || !status) {
    return res.status(400).json({
      erro: 'Informe id_usuario, tipo_notificacao, titulo, mensagem e status'
    });
  }

  const insertQuery = `
    INSERT INTO notificacao_sistema
    (id_usuario, tipo_notificacao, titulo, mensagem, canal, status, opt_out_respeitado, data_envio)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;

  connection.query(
    insertQuery, [ id_usuario, tipo_notificacao, titulo, mensagem, canal || null, status, opt_out_respeitado ?? null, data_envio || null ],
    (err, results) => {
      if (err) {
        return res.status(500).json({ erro: 'Erro ao cadastrar notificacao' });
      }

      res.json({
        mensagem: 'Notificacao cadastrada com sucesso!',
        id_notificacao: results.insertId
      });
    }
  );
});

// Listar notificacoes de um usuario
app.get('/notificacoes/:id_usuario', (req, res) => {
  const { id_usuario } = req.params;

  const selectQuery = `
    SELECT * FROM notificacao_sistema
    WHERE id_usuario = ?
    ORDER BY data_envio DESC
  `;

  connection.query(selectQuery, [id_usuario], (err, results) => {
    if (err) {
      return res.status(500).json({ erro: 'Erro ao buscar notificacoes' });
    }

    res.json(results);
  });
});


// Cadastrar uma nova notificacao
app.post('/notificacoes', (req, res) => {
  const {
    id_usuario,
    tipo_notificacao,
    titulo,
    mensagem,
    canal
  } = req.body;

  // Verificar os campos obrigatorios
  if (!id_usuario || !tipo_notificacao || !titulo || !mensagem) {
    return res.status(400).json({
      erro: 'Preencha todos os campos obrigatorios'
    });
  }

  const insertQuery = `
    INSERT INTO notificacao_sistema
    (id_usuario, tipo_notificacao, titulo, mensagem,
     canal, status, opt_out_respeitado)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  const valores = [
    id_usuario,
    tipo_notificacao,
    titulo,
    mensagem,
    canal || null,
    'pendente',
    null
  ];

  connection.query(insertQuery, valores, (err, result) => {
    if (err) {
      console.error(err);

      return res.status(500).json({
        erro: 'Erro ao cadastrar notificacao'
      });
    }

    res.status(201).json({
      mensagem: 'Notificacao cadastrada com sucesso!',
      id_notificacao: result.insertId
    });
  });
});


app.put('/usuario/:id_usuario/onboarding', (req, res) => {
  const { id_usuario } = req.params;

  //connection.query('UPDATE usuarios SET onboarding_concluido = TRUE WHERE id = ?', [id_usuario], (err, results) => {
  connection.query(`UPDATE usuarios SET onboarding_concluido = TRUE WHERE id_usuario = ${id_usuario}`, (err, results) => {

    //console.log(`UPDATE usuarios SET onboarding_concluido = TRUE WHERE id_usuario = ${id_usuario}`);

      if (err) {
        return res.status(500).json({ erro: 'Erro ao concluir onboarding' });
      }

      if (results.affectedRows === 0) {
        return res.status(404).json({ erro: 'Usuário não encontrado' });
      }

      res.json({ mensagem: 'Onboarding concluído com sucesso!' });
    }
  );
});


// app.get('/alunos', (req, res) => {
//   connection.query('SELECT * FROM alunos', (err, results) => {
//     if (err) {
//       return res.status(500).json({ erro: 'Erro ao buscar alunos'});
//     }
//     res.json(results);
//   });
// });


app.post('/login', (req, res) => {
    const { email, senha } = req.body;

    const loginQuery = `
        SELECT * FROM usuarios
        WHERE email = ?
    `;

    connection.query(loginQuery, [email], (err, results) => {
        if (err) {
            console.error("Erro no login:", err);
            return res.status(500).json({
                erro: 'Erro ao realizar login'
            });
        }

        if (results.length === 0) {
            return res.status(401).json({
                erro: 'Email ou senha incorretos'
            });
        }

        bcrypt.compare(senha, results[0].senha, (err, resultado) => {
            if (err) {
                return res.status(500).json({
                    erro: 'Erro ao verificar senha'
                });
            }

            if (!resultado) {
                return res.status(401).json({
                    erro: 'Email ou senha incorretos'
                });
            }

            res.status(200).json({
                mensagem: 'Login realizado com sucesso!',
                usuario: {
                    id_usuario: results[0].id_usuario,
                    nome: results[0].nome,
                    email: results[0].email,
                    onboarding_concluido: results[0].onboarding_concluido,
                    tipo_perfil: results[0].tipo_perfil
                }
            });
        });
    });
});



// Inicia o servidor
app.listen(port, () => {
  console.log(`Servidor rodando em http://localhost:${port}/`);
});