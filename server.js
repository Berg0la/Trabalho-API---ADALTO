import express from 'express';
import mysql from 'mysql2/promise';

const app = express();
app.use(express.json());

const db = await mysql.createConnection({
    host: 'localhost',
    user: 'root',      
    password: '',      
    database: 'loja_online'
});

const verificarAdmin = (req, res, next) => {
    const role = req.headers['x-role'];
    if (role === 'admin') {
        next();
    } else {
        res.status(403).json({ erro: "Acesso negado. Recurso exclusivo para administradores." });
    }
};

app.post('/clientes', async (req, res) => {
    const { nome, altura, nascimento, city_id } = req.body;
    const cidade_id = city_id || req.body.cidade_id;
    
    if (!nome) {
        return res.status(400).json({ erro: "O campo nome é obrigatório." });
    }
    try {
        const [result] = await db.query(
            'INSERT INTO clientes (nome, altura, nascimento, cidade_id) VALUES (?, ?, ?, ?)',
            [nome, altura || null, nascimento || null, cidade_id || null]
        );
        res.status(201).json({ mensagem: "Cliente cadastrado com sucesso!", id: result.insertId });
    } catch (error) {
        res.status(500).json({ erro: "Erro ao cadastrar cliente.", detalhe: error.message });
    }
});

app.get('/produtos', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM produtos WHERE quantidade > 0');
        res.json(rows);
    } catch (error) {
        res.status(500).json({ erro: "Erro ao buscar produtos." });
    }
});

app.post('/produtos', verificarAdmin, async (req, res) => {
    const { nome, preco, quantidade, categoria_id } = req.body;
    if (!nome || preco === undefined || quantidade === undefined) {
        return res.status(400).json({ erro: "Campos obrigatórios: nome, preco e quantidade." });
    }
    try {
        const [result] = await db.query(
            'INSERT INTO produtos (nome, preco, quantidade, categoria_id) VALUES (?, ?, ?, ?)',
            [nome, preco, quantidade, categoria_id || null]
        );
        res.status(201).json({ mensagem: "Produto criado com sucesso!", id: result.insertId });
    } catch (error) {
        res.status(500).json({ erro: "Erro ao criar produto.", detalhe: error.message });
    }
});

app.put('/produtos/:id', verificarAdmin, async (req, res) => {
    const { id } = req.params;
    const { nome, preco, quantidade, categoria_id } = req.body;
    try {
        const [result] = await db.query(
            'UPDATE produtos SET nome = ?, preco = ?, quantidade = ?, categoria_id = ? WHERE id = ?',
            [nome, preco, quantidade, categoria_id || null, id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ erro: "Produto não encontrado." });
        }
        res.json({ mensagem: "Produto atualizado com sucesso!" });
    } catch (error) {
        res.status(500).json({ erro: "Erro ao atualizar produto." });
    }
});

app.delete('/produtos/:id', verificarAdmin, async (req, res) => {
    const { id } = req.params;
    try {
        const [result] = await db.query('DELETE FROM produtos WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ erro: "Produto não encontrado." });
        }
        res.json({ mensagem: "Produto excluído com sucesso!" });
    } catch (error) {
        res.status(500).json({ erro: "Erro ao excluir produto. Verifique se ele não pertence a um pedido existente." });
    }
});

app.post('/pedidos', async (req, res) => {
    const { cliente_id, endereco, itens } = req.body;
    
    if (!cliente_id || !endereco || !itens || !Array.isArray(itens) || itens.length === 0) {
        return res.status(400).json({ erro: "Dados insuficientes para realizar o pedido." });
    }

    try {
        const horario = new Date();
        
        const [pedidoResult] = await db.query(
            'INSERT INTO pedidos (horario, endereco, cliente_id) VALUES (?, ?, ?)',
            [horario, endereco, cliente_id]
        );
        const pedidoId = pedidoResult.insertId;

        for (const item of itens) {
            const [prodRows] = await db.query('SELECT preco, quantidade FROM produtos WHERE id = ?', [item.produto_id]);
            
            if (prodRows.length === 0) {
                throw new Error(`Produto com ID ${item.produto_id} não existe.`);
            }

            const produto = prodRows[0];
            if (produto.quantidade < item.quantidade) {
                throw new Error(`Estoque insuficiente para o produto ID ${item.produto_id}. Estoque disponível: ${produto.quantidade}`);
            }

            await db.query(
                'INSERT INTO pedidos_produtos (pedido_id, product_id, preco, quantidade) VALUES (?, ?, ?, ?)',
                [pedidoId, item.produto_id, produto.preco, item.quantidade]
            );

            await db.query(
                'UPDATE produtos SET quantidade = quantidade - ? WHERE id = ?',
                [item.quantidade, item.produto_id]
            );
        }

        res.status(201).json({ mensagem: "Pedido realizado com sucesso!", pedido_id: pedidoId });
    } catch (error) {
        res.status(400).json({ erro: "Falha ao processar o pedido.", detalhe: error.message });
    }
});

app.get('/pedidos', async (req, res) => {
    const { cliente_id } = req.query;
    const role = req.headers['x-role'];

    try {
        let query = 'SELECT * FROM pedidos';
        let params = [];

        if (role !== 'admin') {
            if (!cliente_id) {
                return res.status(400).json({ erro: "Clientes comuns precisam informar o seu 'cliente_id' na URL para consultar." });
            }
            query += ' WHERE cliente_id = ?';
            params.push(cliente_id);
        }

        const [pedidos] = await db.query(query, params);
        res.json(pedidos);
    } catch (error) {
        res.status(500).json({ erro: "Erro ao buscar a listagem de pedidos." });
    }
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Servidor iniciado com sucesso na porta ${PORT}`);
});